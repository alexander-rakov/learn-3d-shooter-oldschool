'use strict';
/*
 * 3D vectors. A vector (or point) is a plain array [x, y, z].
 *
 * The world is Part 4's, with the third axis made official: x right and
 * y down as seen on the map, z up. 1 unit is still one Wolfenstein cell.
 */

function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }

/** a + b·k: start at a and go k steps of b. */
function addScaled(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }

/** The point a fraction f of the way from a to b. */
function lerp(a, b, f) { return addScaled(a, sub(b, a), f); }

/** Step 1's dot product with one more term. Still |a||b| cos θ, still "how much of a lies along b". */
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

function magnitude(a) { return Math.hypot(a[0], a[1], a[2]); }
function normalize(a) { return scale(a, 1 / magnitude(a)); }

/**
 * The cross product: a vector at right angles to both a and b. Its length is
 * the area of the parallelogram they span. Its z component is step 15's 2D
 * cross product; x and y are the same formula with the axes rotated round.
 */
function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// ------------------------------------------------------------- planes

/*
 * A plane is { n, d }: all points p with n·p = d. n is a unit vector, the
 * plane's normal, and d is how far the plane is from the origin along it.
 */

function makePlane(n, d) { return { n, d }; }

/** The plane through three points that go CLOCKWISE as seen from its front. */
function planeFromPoints(a, b, c) {
  const n = normalize(cross(sub(b, a), sub(c, a)));
  return makePlane(n, dot(n, a));
}

/** Signed distance: positive in front of the plane, negative behind it. */
function distance(plane, p) { return dot(plane.n, p) - plane.d; }

/**
 * Cuts a convex polygon with a plane and returns the part in front of it (a
 * new list of points), or [] if there is none. Sutherland–Hodgman: walk
 * round the edges, keep the points in front, and add a new point wherever an
 * edge crosses the plane.
 */
function clipPolygon(points, plane) {
  const out = [];
  let a = points[points.length - 1], da = distance(plane, a);
  for (const b of points) {
    const db = distance(plane, b);
    if ((da >= 0) !== (db >= 0)) out.push(lerp(a, b, da / (da - db)));   // the edge crosses
    if (db >= 0) out.push(b);
    a = b; da = db;
  }
  return out;
}

/** Cuts a polygon with several planes, one after the other. */
function clipToPlanes(points, planes) {
  for (const plane of planes) {
    points = clipPolygon(points, plane);
    if (points.length === 0) break;
  }
  return points;
}
