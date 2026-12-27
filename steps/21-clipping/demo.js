'use strict';
// Step 21 demos: one polygon and one plane, then a whole scene and the view frustum.

// ------------------------------------------------------------ demo 1: clip a polygon with a plane

(function clipDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('c-canvas'));
  const readout = document.getElementById('c-readout');
  const view = makeView(64, 0, 0);
  const keep = (o) => { o.x = Math.max(0.2, Math.min(9.8, o.x)); o.y = Math.max(0.2, Math.min(4.8, o.y)); };
  const at = (x, y) => ({ x, y, constrain: keep });
  const corners = [at(3.2, 0.8), at(6.6, 0.9), at(7.6, 3), at(5.4, 4.4), at(2.6, 3.4)];
  const line1 = at(4, 4.6), line2 = at(6.6, 0.4);

  function draw() {
    clear(ctx, w, h);
    drawGrid(ctx, view, w, h);
    // A plane standing upright on the page: through both handles and a point above one of them.
    const a = [line1.x, line1.y, 0], b = [line2.x, line2.y, 0];
    const plane = planeFromPoints(a, b, add(a, [0, 0, 1]));
    const pts = corners.map((c) => [c.x, c.y, 0]);
    const kept = clipPolygon(pts, plane);

    const path = (list) => {
      ctx.beginPath();
      list.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, view.sx(p[0]), view.sy(p[1])));
      ctx.closePath();
    };
    path(pts);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = C.dim;
    ctx.stroke();
    ctx.setLineDash([]);
    if (kept.length) {
      path(kept);
      ctx.fillStyle = 'rgba(6,214,160,0.22)';
      ctx.fill();
      ctx.strokeStyle = C.plane;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    const dir = normalize(sub(b, a)), mid = lerp(a, b, 0.5);
    const from = addScaled(mid, dir, -20), to = addScaled(mid, dir, 20);
    line(ctx, view.sx(from[0]), view.sy(from[1]), view.sx(to[0]), view.sy(to[1]), C.player, 1.5);
    arrow(ctx, view.sx(mid[0]), view.sy(mid[1]), view.sx(mid[0] + plane.n[0] * 0.8), view.sy(mid[1] + plane.n[1] * 0.8), C.dir, 2);
    label(ctx, 'n', view.sx(mid[0] + plane.n[0]), view.sy(mid[1] + plane.n[1]), C.dir, 'center');
    for (const k of [line1, line2]) { disc(ctx, view.sx(k.x), view.sy(k.y), 6, C.player); }

    pts.forEach((p, i) => {
      const d = distance(plane, p);
      disc(ctx, view.sx(p[0]), view.sy(p[1]), 5, d >= 0 ? C.plane : C.warn);
      label(ctx, fmt(d), view.sx(p[0]) + 9, view.sy(p[1]) - 10, d >= 0 ? C.plane : C.warn);
    });
    const fresh = kept.filter((p) => !pts.includes(p));
    for (const p of fresh) { disc(ctx, view.sx(p[0]), view.sy(p[1]), 4, C.hit); }

    let text = `plane: n = (${plane.n.slice(0, 2).map((k) => fmt(k)).join(', ')}, 0), d = ${fmt(plane.d)}\n` +
      `${pts.length} corners in, ${kept.length} out`;
    pts.forEach((b2, i) => {
      const a2 = pts[(i + pts.length - 1) % pts.length], da = distance(plane, a2), db = distance(plane, b2);
      if ((da >= 0) === (db >= 0)) return;
      text += `\nedge crosses the plane at ${fmt(da)} / (${fmt(da)} − ${fmt(db)} ) = ${(da / (da - db)).toFixed(2)} of its length`;
    });
    readout.textContent = text;
  }
  enableDrag(canvas, view, [...corners, line1, line2], draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: the frustum

const SCENE = [
  { color: [110, 122, 150], polys: boxPolygons([0, 0, 0], [1, 1, 1]) },
  { color: [248, 150, 30], polys: boxPolygons([2.5, -1.6, 0], [3.3, -0.8, 1.6]) },
  { color: [179, 136, 255], polys: boxPolygons([3.6, 0.6, 0], [4.8, 1.8, 0.7]) },
  { color: [6, 214, 160], polys: pyramidPolygons(1.6, 2.6, 0.7, 0, 1.4) },
  { color: [76, 201, 240], polys: boxPolygons([-1.8, -2, 0.8], [-0.8, -1, 1.4]) },
].flatMap(({ color, polys }) => polys.map((points) => {
  const plane = planeFromPoints(points[0], points[1], points[2]);
  const k = 0.7 + 0.25 * plane.n[2] - 0.15 * Math.abs(plane.n[1]);
  return { points, plane, color: color.map((v) => Math.round(v * k)) };
}));

(function frustumDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('f-view'));
  const out = setupCanvas(document.getElementById('f-out'));
  const keys = keyboard(document.getElementById('f-game'));
  const ui = controls(['f-sides', 'f-tops', 'f-near', 'f-cull']);
  const readout = document.getElementById('f-readout');
  const cam = createCamera([-1.5, 1.2, 1.1], -0.25, -0.12, w, h);
  mouseLook(canvas, cam);
  const outside = orbitCamera(out.canvas, out.w, out.h, [1.2, 0.3, 0.5], 9.5, -1.9, -0.6);

  animate((dt) => {
    flyCamera(cam, keys, dt);
    const [near, left, right, bottom, top] = frustumPlanes(cam);
    const planes = [];
    if (ui['f-near']) planes.push(near);
    if (ui['f-sides']) planes.push(left, right);
    if (ui['f-tops']) planes.push(bottom, top);

    let culled = 0, gone = 0, most = 0;
    const visible = [];
    for (const f of SCENE) {
      if (ui['f-cull'] && distance(f.plane, cam.pos) <= 0) { culled++; continue; }
      const points = clipToPlanes(f.points, planes);
      if (points.length < 3) { gone++; continue; }
      most = Math.max(most, points.length);
      visible.push({ ...f, points });
    }
    // Nothing decides yet what's in front, so draw the far ones first and hope (step 23 does better).
    const far = (c, f) => magnitude(sub(f.points.reduce(add).map((v) => v / f.points.length), c.pos));
    const sorted = (c) => [...visible].sort((a, b) => far(c, b) - far(c, a));

    clear(ctx, w, h);
    for (let i = -5; i <= 8; i++) {
      line3(ctx, cam, [i, -5, 0], [i, 6, 0], C.grid);
      if (i <= 6) line3(ctx, cam, [-5, i, 0], [8, i, 0], C.grid);
    }
    for (const f of sorted(cam)) polygon3(ctx, cam, f.points, `rgb(${f.color})`, 'rgba(0,0,0,0.5)');

    clear(out.ctx, out.w, out.h);
    for (let i = -4; i <= 6; i++) {
      line3(out.ctx, outside, [i, -4, 0], [i, 5, 0], C.grid);
      if (i <= 5) line3(out.ctx, outside, [-4, i, 0], [6, i, 0], C.grid);
    }
    for (const f of SCENE) polygon3(out.ctx, outside, f.points, null, `rgba(${f.color},0.4)`);
    for (const f of sorted(outside)) polygon3(out.ctx, outside, f.points, `rgba(${f.color},0.75)`, '#fff');
    const tx = cam.w / 2 / cam.f, ty = cam.h / 2 / cam.f, R = 5;
    const far4 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) =>
      addScaled(cam.pos, add(cam.fwd, add(scale(cam.right, a * tx), scale(cam.up, b * ty))), R));
    far4.forEach((p, i) => {
      line3(out.ctx, outside, cam.pos, p, 'rgba(255,209,102,0.7)');
      line3(out.ctx, outside, p, far4[(i + 1) % 4], 'rgba(255,209,102,0.3)');
    });
    const e = project(outside, toCamera(outside, cam.pos));
    disc(out.ctx, e.x, e.y, 4, C.player);

    readout.textContent =
      `${SCENE.length} polygons: ${culled} face away, ${gone} are entirely outside the view, ${visible.length} are left\n` +
      `${planes.length} planes; the polygon with the most corners after clipping has ${most}`;
  });
})();
