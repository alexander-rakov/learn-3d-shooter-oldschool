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
