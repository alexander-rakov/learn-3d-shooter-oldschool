'use strict';
/*
 * Brushes: the solid blocks a level is built from.
 *
 * A brush is a list of planes facing outwards; the solid is everything
 * behind all of them. That's always a convex shape: a box is six planes, a
 * ramp is a box with a seventh plane cutting its top off at an angle.
 *
 * `tex` is a texture name from textures.js, or { wall, floor, ceil } for a
 * different one depending on which way each plane faces.
 */

function makeBrush(planes) {
  const brush = { planes, box: null };
  const polygons = brushPolygons(brush);
  if (polygons.length < 4) throw new Error('this brush is empty: one of its planes probably faces the wrong way');
  brush.box = boundsOf(polygons.flatMap((f) => f.points));
  return brush;
}

function texFor(tex, n) {
  if (typeof tex === 'string') return tex;
  return n[2] > 0.5 ? tex.floor : n[2] < -0.5 ? tex.ceil : tex.wall;
}

/** An axis-aligned box from corner min to corner max. */
function boxPlanes(min, max, tex) {
  const planes = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const n = [0, 0, 0];
      n[axis] = sign;
      planes.push({ n, d: sign < 0 ? -min[axis] : max[axis], tex: texFor(tex, n) });
    }
  }
  return planes;
}

function box(min, max, tex) { return makeBrush(boxPlanes(min, max, tex)); }

/** A brush with everything in front of the plane through a, b, c cut off. (Clockwise from outside.) */
function cutBrush(brush, a, b, c, tex) {
  const plane = planeFromPoints(a, b, c);
  return makeBrush([...brush.planes, { ...plane, tex: texFor(tex, plane.n) }]);
}

/** A box whose top slopes from full height on one side ('+x', '-x', '+y' or '-y') down to nothing on the other. */
function ramp(min, max, highSide, tex) {
  const axis = highSide[1] === 'x' ? 0 : 1, up = highSide[0] === '+';
  const low = [min[0], min[1], min[2]], high = [min[0], min[1], max[2]];
  (up ? high : low)[axis] = max[axis];
  const along = [0, 0, 0];
  along[1 - axis] = 1;
  // Three points on the slope. Swap two of them if the plane would face down.
  const flip = cross(sub(high, low), along)[2] < 0;
  const side = add(low, along);
  return flip ? cutBrush(box(min, max, tex), low, side, high, tex) : cutBrush(box(min, max, tex), low, high, side, tex);
}

/** An upright column with n sides. */
function column(cx, cy, r, n, z0, z1, tex) {
  const planes = boxPlanes([0, 0, z0], [0, 0, z1], tex).filter((p) => p.n[2] !== 0);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * 2 * Math.PI, normal = [Math.cos(a), Math.sin(a), 0];
    planes.push({ n: normal, d: dot(normal, [cx, cy, 0]) + r, tex: texFor(tex, normal) });
  }
  return makeBrush(planes);
}

/**
 * Digs a box-shaped hole out of a list of box brushes. Each box that overlaps
 * the hole is replaced by up to six smaller boxes around it. This is how our
 * level starts: one big block of rock with rooms carved out. The new faces
 * looking into the hole get the hole's texture.
 */
function carve(boxes, min, max, tex) {
  const out = [];
  for (const b of boxes) {
    const lo = [...b.min], hi = [...b.max];
    if ([0, 1, 2].some((i) => min[i] >= hi[i] || max[i] <= lo[i])) { out.push(b); continue; }
    for (const i of [2, 0, 1]) {                        // floors and ceilings first
      if (min[i] > lo[i]) {                             // the part below the hole on this axis
        const piece = { min: [...lo], max: [...hi], tex: [...b.tex] };
        piece.max[i] = min[i];
        piece.tex[i * 2 + 1] = tex;
        out.push(piece);
        lo[i] = min[i];
      }
      if (max[i] < hi[i]) {                             // and the part above it
        const piece = { min: [...lo], max: [...hi], tex: [...b.tex] };
        piece.min[i] = max[i];
        piece.tex[i * 2] = tex;
        out.push(piece);
        hi[i] = max[i];
      }
    }
  }
  return out;
}

/** A block of solid rock, ready for carve(). `tex` is one texture per plane, in boxPlanes' order. */
function rock(min, max, tex) { return [{ min, max, tex: Array(6).fill(tex) }]; }

/** Turns carved boxes into brushes. */
function rockBrushes(boxes) {
  return boxes.map((b) => makeBrush(boxPlanes(b.min, b.max, 'stone').map((p, i) => ({ ...p, tex: texFor(b.tex[i], p.n) }))));
}

// ------------------------------------------------------------- brushes to polygons

const HUGE = 100;

/** A huge square lying in a plane, clockwise as seen from the front. */
function hugePolygon(plane) {
  const { n } = plane;
  // Any direction not along n will do to start with; two cross products make it square.
  const start = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const u = normalize(cross(start, n)), w = cross(n, u);    // u × w = n
  const o = scale(n, plane.d);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => addScaled(addScaled(o, u, a * HUGE), w, b * HUGE));
}

/** Twice a polygon's area: the cross products of the triangles it's made of, added up. */
function doubleArea(points) {
  let sum = [0, 0, 0];
  for (let i = 2; i < points.length; i++) sum = add(sum, cross(sub(points[i - 1], points[0]), sub(points[i], points[0])));
  return magnitude(sum);
}

/**
 * A brush's faces: for each plane, a huge square cut down by all the others.
 * A plane that only touches the brush at a point or an edge, like the box
 * around a pyramid at its tip, leaves nothing worth keeping.
 */
function brushPolygons(brush) {
  const out = [];
  for (const plane of brush.planes) {
    const others = brush.planes.filter((p) => p !== plane).map(flipPlane);
    const points = clipToPlanes(hugePolygon(plane), others);
    if (points.length >= 3 && doubleArea(points) > 1e-6) out.push({ points, plane });
  }
  return out;
}

/**
 * The parts of a polygon that are outside a brush. Cut it with each of the
 * brush's planes in turn: whatever is in front of one is outside, and we're
 * done with it; the rest goes on to the next plane. What is still left after
 * the last plane is inside the brush, and is dropped.
 *
 * If the polygon lies IN one of the planes, two brushes share a surface. Back
 * to back, it's buried between them, so it counts as inside. Facing the same
 * way, one of the two has to be kept: `keepShared` says if it's this one.
 */
function outsideBrush(points, plane, brush, keepShared) {
  const kept = [];
  let rest = points;
  for (const p of brush.planes) {
    const { front, back, on } = splitPolygon(rest, p);
    if (on) {
      if (keepShared && dot(p.n, plane.n) > 0) return [points];
      continue;
    }
    if (front) kept.push(front);
    if (!back) return [points];          // all of it is outside: leave it in one piece
    rest = back;
  }
  return kept;
}

/** Every brush's faces, minus the parts buried inside other brushes. */
function visibleSurface(brushes) {
  const faces = [];
  brushes.forEach((brush, i) => {
    for (const { points, plane } of brushPolygons(brush)) {
      let pieces = [points];
      brushes.forEach((other, j) => {
        if (i === j || !boxesTouch(brush.box, other.box)) return;
        pieces = pieces.flatMap((piece) => boxesTouch(boundsOf(piece), other.box)
          ? outsideBrush(piece, plane, other, i < j) : [piece]);
      });
      for (const piece of pieces) faces.push(makeFace(piece, plane, plane.tex));
    }
  });
  return faces;
}
