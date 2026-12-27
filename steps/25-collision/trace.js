'use strict';
/*
 * Moving a point through a BSP tree until it hits something, and the trick
 * that makes it work for a box: grow the level instead of the point.
 */

/**
 * Follows the straight line from a to b and stops where it first enters
 * rock. Returns { fraction, normal, pos }: how far along it got (1 = all the
 * way), the normal of the plane it hit (null if none), and where it is.
 */
function trace(root, a, b) {
  const hit = { fraction: 1, normal: null, pos: b };
  if (!walkTrace(root, 0, 1, a, b, null, hit)) return hit;
  // Stay a hair away from the surface, so rounding can never put us inside it.
  if (hit.normal) {
    const speed = -dot(hit.normal, sub(b, a));          // how fast we approach the plane
    hit.fraction = Math.max(0, hit.fraction - (speed > 1e-9 ? SKIN / speed : 0));
  }
  hit.pos = lerp(a, b, hit.fraction);
  return hit;
}

const SKIN = 1 / 512;

/**
 * The part of the line between fractions f1 and f2, which runs from p1 to p2,
 * inside one node. `normal` is the plane we crossed to get here. Visits the
 * leaves in the order the line passes through them; true means "hit, stop".
 */
function walkTrace(node, f1, f2, p1, p2, normal, hit) {
  if (node.leaf) {
    if (!node.solid) return false;
    hit.fraction = f1;
    hit.normal = normal;
    return true;
  }
  const d1 = distance(node.plane, p1), d2 = distance(node.plane, p2);
  if (d1 >= 0 && d2 >= 0) return walkTrace(node.front, f1, f2, p1, p2, normal, hit);
  if (d1 < 0 && d2 < 0) return walkTrace(node.back, f1, f2, p1, p2, normal, hit);
  // It crosses the plane: first the near part on our side, then the far part on the other.
  const f = d1 / (d1 - d2), fm = f1 + (f2 - f1) * f, mid = lerp(p1, p2, f);
  const front = d1 >= 0;
  return walkTrace(front ? node.front : node.back, f1, fm, p1, mid, normal, hit) ||
         walkTrace(front ? node.back : node.front, fm, f2, mid, p2, front ? node.plane.n : scale(node.plane.n, -1), hit);
}

/**
 * A brush grown so that "the box touches the brush" becomes "the box's origin
 * is inside the grown brush". Each plane moves out by the distance from the
 * box's origin to the corner that would touch it first.
 *
 * Where a brush comes to a sharp corner, that alone would grow it too far out
 * at the tip. So it first gets the sides of its own bounding box as extra
 * planes, which blunt the tip where the player's box really stops.
 */
function growBrush(brush, min, max) {
  const sides = boxPlanes(brush.box.min, brush.box.max, 'stone').filter((s) => !brush.planes.some((p) => dot(p.n, s.n) > 1 - 1e-9));
  return makeBrush([...brush.planes, ...sides].map(({ n, d, tex }) => {
    let reach = 0;
    for (let i = 0; i < 3; i++) reach += n[i] * (n[i] > 0 ? min[i] : max[i]);
    return { n, d: d - reach, tex };
  }));
}

/** A BSP tree in which the player is a single point. */
function buildHull(brushes, min, max) {
  return compileLevel(brushes.map((b) => growBrush(b, min, max))).root;
}
