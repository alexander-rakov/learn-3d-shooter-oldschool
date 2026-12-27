'use strict';
/*
 * A camera that can look up and down.
 *
 * Its orientation is three unit vectors at right angles: `right`, `up` and
 * `fwd`. Step 3's d is `fwd`; step 3's p is `right`, except that its length
 * is now always 1 and the field of view lives in `f` instead.
 */

const MAX_PITCH = 1.5;           // just short of straight up (π/2 = 1.571)

/** fovDegrees is the horizontal field of view; w × h the screen it draws on. */
function createCamera(pos, yaw, pitch, w = 320, h = 200, fovDegrees = 90) {
  const cam = {
    pos, yaw, pitch, w, h,
    f: (w / 2) / Math.tan(fovDegrees * Math.PI / 360),   // distance to the screen, in pixels
    right: null, up: null, fwd: null,
  };
  aimCamera(cam);
  return cam;
}

/**
 * Recomputes the three axes from the two angles. Yaw is step 2's angle on
 * the map. Pitch tilts `fwd` up out of the map and `up` back by the same
 * angle; `right` stays level, because we never roll.
 */
function aimCamera(cam) {
  cam.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, cam.pitch));
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  cam.fwd   = [cp * cy, cp * sy, sp];
  cam.right = [-sy, cy, 0];              // perp of (cos yaw, sin yaw), as in step 3
  cam.up    = [-sp * cy, -sp * sy, cp];
}

/**
 * World point → camera space [u, w, v]: how far it is to the right, up and
 * forward of the eye. Three dot products: multiplying by the inverse (the
 * transpose) of the camera matrix.
 */
function toCamera(cam, p) {
  const r = sub(p, cam.pos);
  return [dot(r, cam.right), dot(r, cam.up), dot(r, cam.fwd)];
}

/** Camera space → pixels. Only valid for points in front of the eye (v > 0). */
function project(cam, [u, w, v]) {
  return { x: cam.w / 2 + cam.f * u / v, y: cam.h / 2 - cam.f * w / v };
}

const NEAR_PLANE = 0.05;         // step 16's near plane

/**
 * The view frustum: five planes, in world space, with everything we can see
 * in front of all of them. The four side planes pass through the eye. A point
 * is inside the left edge of the screen when u/v ≥ −tan, that is when
 * u + tan·v ≥ 0, which is a dot product with right + tan·fwd.
 */
function frustumPlanes(cam) {
  const tx = cam.w / 2 / cam.f, ty = cam.h / 2 / cam.f;
  const { right, up, fwd, pos } = cam;
  const through = (n) => { n = normalize(n); return makePlane(n, dot(n, pos)); };
  return [
    makePlane(fwd, dot(fwd, pos) + NEAR_PLANE),
    through(addScaled(right, fwd, tx)),              // left
    through(addScaled(scale(right, -1), fwd, tx)),   // right
    through(addScaled(up, fwd, ty)),                 // bottom
    through(addScaled(scale(up, -1), fwd, ty)),      // top
  ];
}

// ------------------------------------------------------------- flying

const FLY_SPEED = 3.5;           // units per second
const LOOK_SPEED = 1.8;          // radians per second, for the arrow keys
const MOUSE_SPEED = 0.005;       // radians per pixel

/** Arrow keys turn and look up and down. */
function lookKeys(cam, keys, dt) {
  if (keys.has('ArrowLeft'))  cam.yaw -= LOOK_SPEED * dt;
  if (keys.has('ArrowRight')) cam.yaw += LOOK_SPEED * dt;
  if (keys.has('ArrowUp'))    cam.pitch += LOOK_SPEED * dt;
  if (keys.has('ArrowDown'))  cam.pitch -= LOOK_SPEED * dt;
  aimCamera(cam);
}

/** Free flight: W S along the view direction, A D sideways, E Q straight up and down, Shift faster. */
function flyCamera(cam, keys, dt) {
  lookKeys(cam, keys, dt);
  let move = [0, 0, 0];
  if (keys.has('KeyW')) move = add(move, cam.fwd);
  if (keys.has('KeyS')) move = sub(move, cam.fwd);
  if (keys.has('KeyD')) move = add(move, cam.right);
  if (keys.has('KeyA')) move = sub(move, cam.right);
  if (keys.has('KeyE')) move[2] += 1;
  if (keys.has('KeyQ')) move[2] -= 1;
  const len = magnitude(move);
  if (len < 1e-6) return;
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2 : 1;
  cam.pos = addScaled(cam.pos, move, FLY_SPEED * fast * dt / len);
}

/**
 * Dragging on the view looks around. If lock() is true, a click captures the
 * mouse instead (step 14's pointer lock), and moving it is enough.
 */
function mouseLook(canvas, cam, lock = () => false) {
  let dragging = false;
  const locked = () => document.pointerLockElement === canvas;
  canvas.addEventListener('pointerdown', (e) => {
    if (lock()) { if (!locked()) canvas.requestPointerLock(); return; }
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging && !locked()) return;
    cam.yaw += e.movementX * MOUSE_SPEED;
    cam.pitch -= e.movementY * MOUSE_SPEED;
    aimCamera(cam);
  });
  const end = () => { dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}
