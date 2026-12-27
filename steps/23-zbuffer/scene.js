'use strict';
/*
 * A few shapes to look at, until step 24 brings proper levels. Each is a list
 * of polygons, clockwise as seen from the front.
 */

/** The six sides of a box, facing outwards. With `inward`, facing in: a room. */
function boxPolygons(min, max, inward = false) {
  const out = [];
  for (let axis = 0; axis < 3; axis++) {
    const b = (axis + 1) % 3, c = (axis + 2) % 3;       // the two axes along this side
    for (const [at, positive] of [[max[axis], true], [min[axis], false]]) {
      const corner = (kb, kc) => { const p = [0, 0, 0]; p[axis] = at; p[b] = kb; p[c] = kc; return p; };
      const points = [corner(min[b], min[c]), corner(max[b], min[c]), corner(max[b], max[c]), corner(min[b], max[c])];
      out.push(positive !== inward ? points : points.reverse());
    }
  }
  return out;
}

/** A pyramid: four triangles and a square bottom. */
function pyramidPolygons(cx, cy, r, z0, z1) {
  const base = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [cx + x, cy + y, z0]);
  const tip = [cx, cy, z1];
  return [[...base].reverse(), ...base.map((p, i) => [p, base[(i + 1) % 4], tip].reverse())];
}
