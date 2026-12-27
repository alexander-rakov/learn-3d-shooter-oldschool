'use strict';
/*
 * Drawing the world the way Quake really did: no z-buffer test, and no pixel
 * drawn twice. All polygons are turned into edges first. Then each row of the
 * screen is swept once from left to right, to find out which surface is in
 * front in every stretch of it, and only those stretches are drawn.
 */

/** Turns every edge of a face into an entry in `starts`, listed under the first row it touches. */
function addEdges(cam, surface, points, starts, stats) {
  const h = cam.h;
  let a = points[points.length - 1];
  for (const b of points) {
    // As in scanPolygon: clockwise, so edges going up are on the left. That's where the surface begins.
    const opens = b.y < a.y;
    const [top, bot] = opens ? [b, a] : [a, b];
    const first = Math.max(0, Math.ceil(top.y - 0.5)), last = Math.min(h, Math.ceil(bot.y - 0.5));
    if (first < last) {
      const slope = (bot.x - top.x) / (bot.y - top.y);
      starts[first].push({ x: top.x + (first + 0.5 - top.y) * slope, slope, last, opens, surface });
      stats.edges++;
    }
    a = b;
  }
}

/**
 * Sweeps one row. `active` holds the edges that cross it, sorted by x.
 * Between two edges nothing changes, so one surface is in front all the way.
 * That's the open surface with the lowest `order`: its place in the
 * front-to-back walk of the BSP tree. No depths are compared.
 * Calls emit(surface, x0, x1) for each span.
 */
function sweepRow(active, w, emit) {
  const open = [];                       // surfaces we're inside of, nearest first
  let current = null, start = 0;
  for (const e of active) {
    const s = e.surface;
    // Rounding can make a surface close just before it opens, so count instead of trusting the order.
    s.count += e.opens ? 1 : -1;
    if (e.opens && s.count === 1) {
      let i = open.length;
      while (i > 0 && open[i - 1].order > s.order) i--;
      open.splice(i, 0, s);
    } else if (!e.opens && s.count === 0) {
      open.splice(open.indexOf(s), 1);
    } else continue;

    if (open[0] !== current) {           // someone else is in front now
      const x = Math.max(0, Math.min(w, Math.ceil(e.x - 0.5)));
      if (current && x > start) emit(current, start, x);
      current = open[0] ?? null;
      start = x;
    }
  }
}

/** Sorts by x. The order hardly changes from row to row, and insertion sort is fast on nearly sorted lists. */
function sortEdges(active) {
  for (let i = 1; i < active.length; i++) {
    const e = active[i];
    let j = i - 1;
    while (j >= 0 && active[j].x > e.x) { active[j + 1] = active[j]; j--; }
    active[j + 1] = e;
  }
}

/**
 * Draws the level, each pixel once. The z-buffer is written, not read, so
 * that things that aren't part of the level can be drawn afterwards with
 * drawFace. opts.watchRow asks for one row's edges and spans, for the demo.
 */
function renderEdges(screen, cam, level, opts = {}) {
  const frustum = frustumPlanes(cam);
  const faces = visibleFaces(cam, level, frustum, opts);
  screen.clear();
  const stats = { edges: 0, spans: 0, surfaces: 0, row: null };

  const starts = Array.from({ length: screen.h }, () => []);
  faces.forEach((face, order) => {
    const points = clipToPlanes(face.points, frustum);
    if (points.length < 3) return;
    const surface = { face, order, count: 0, g: gradients(cam, face), drawn: false };
    addEdges(cam, surface, points.map((p) => project(cam, toCamera(cam, p))), starts, stats);
  });

  let active = [];
  for (let y = 0; y < screen.h; y++) {
    active = active.filter((e) => e.last > y);          // edges that have ended
    active.push(...starts[y]);                          // and those that begin here
    sortEdges(active);
    const watch = y === opts.watchRow ? (stats.row = { edges: active.map((e) => ({ ...e })), spans: [] }) : null;
    sweepRow(active, screen.w, (surface, x0, x1) => {
      const { face } = surface;
      if (!surface.drawn) { surface.drawn = true; stats.surfaces++; }
      if (!face.surface) face.surface = buildSurface(face);      // hidden faces never get one
      drawSpan(screen, surface.g, face, y, x0, x1, false);
      stats.spans++;
      if (watch) watch.spans.push({ surface, x0, x1 });
    });
    for (const e of active) { e.x += e.slope; e.surface.count = 0; }
  }
  return stats;
}
