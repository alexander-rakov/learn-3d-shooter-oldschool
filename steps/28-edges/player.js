'use strict';
/*
 * Walking, sliding, stairs, falling and jumping. The numbers are Quake's,
 * divided by 64 (one of our units is a 64-texel texture, as it was there).
 */

const PLAYER_MIN = [-0.25, -0.25, 0];       // the player's box; its origin is between the feet
const PLAYER_MAX = [0.25, 0.25, 0.875];
const EYE_HEIGHT = 0.72;

const MAX_SPEED = 5;             // units per second
const GRAVITY = 12.5;            // units per second, per second
const JUMP_SPEED = 4.2;          // enough to clear about 0.7
const MAX_STEP = 0.28;           // walk up steps this high without jumping
const FRICTION = 4;
const STOP_SPEED = 1.56;         // friction brakes at least as hard as at this speed
const ACCELERATE = 10;
const AIR_SPEED = 0.47;          // how much speed you can add in one direction in the air
const WALKABLE = 0.7;            // a surface is floor, not wall, if its normal's z is above this (about 45°)

function createPlayer(pos, yaw) {
  return { pos, vel: [0, 0, 0], yaw, onGround: false, eyeZ: pos[2] + EYE_HEIGHT };
}

/** Removes the part of a velocity that goes into a surface: step 8's sliding, for any plane. */
function clipVelocity(vel, normal) {
  const into = dot(vel, normal);
  return into < 0 ? addScaled(vel, normal, -into) : vel;
}

/**
 * Moves for dt, sliding along whatever is in the way. One wall: drop the part
 * of the velocity going into it and carry on with the time that's left. Two
 * walls at once: slide along the crease between them, which is at right
 * angles to both normals, their cross product.
 */
function slideMove(hull, pos, vel, dt) {
  const normals = [];
  for (let bump = 0; bump < 4 && dt > 0; bump++) {
    const t = trace(hull, pos, addScaled(pos, vel, dt));
    pos = t.pos;
    if (!t.normal) break;
    dt *= 1 - t.fraction;
    normals.push(t.normal);
    let next = clipVelocity(vel, t.normal);
    const against = normals.find((n) => dot(next, n) < -1e-6);
    if (against) {
      const crease = normalize(cross(against, t.normal));
      next = scale(crease, dot(crease, vel));
      if (normals.some((n) => dot(next, n) < -1e-6)) next = [0, 0, 0];   // a corner of three
    }
    vel = next;
  }
  return { pos, vel };
}

/**
 * slideMove, plus stairs: if something stopped us, try the same move again
 * from a step higher up, then settle back down. Keep whichever got further.
 */
function stepMove(hull, p, dt) {
  const flat = slideMove(hull, p.pos, p.vel, dt);
  if (p.onGround) {
    const raised = trace(hull, p.pos, addScaled(p.pos, [0, 0, 1], MAX_STEP)).pos;
    const over = slideMove(hull, raised, p.vel, dt);
    const down = trace(hull, over.pos, addScaled(over.pos, [0, 0, -1], raised[2] - p.pos[2] + MAX_STEP));
    const far = (q) => Math.hypot(q[0] - p.pos[0], q[1] - p.pos[1]);
    if (down.normal && down.normal[2] > WALKABLE && far(down.pos) >= far(flat.pos) - 1e-6) {
      p.pos = down.pos;
      p.vel = [over.vel[0], over.vel[1], 0];
      return;
    }
  }
  p.pos = flat.pos;
  p.vel = flat.vel;
}

/** Speeds up towards `wish` (a unit vector), but never past `limit` measured ALONG it. */
function accelerate(p, wish, limit, amount) {
  const missing = limit - dot(p.vel, wish);
  if (missing > 0) p.vel = addScaled(p.vel, wish, Math.min(amount, missing));
}

/** One frame of player physics. W S A D walk, Space jumps, Shift walks slowly. */
function movePlayer(hull, p, keys, dt) {
  const below = trace(hull, p.pos, addScaled(p.pos, [0, 0, -1], 0.02));
  p.onGround = p.vel[2] <= 1 && below.normal !== null && below.normal[2] > WALKABLE;

  if (p.onGround) {
    const speed = magnitude(p.vel);
    if (speed > 0) p.vel = scale(p.vel, Math.max(0, 1 - Math.max(speed, STOP_SPEED) * FRICTION * dt / speed));
    if (keys.has('Space')) { p.vel[2] = JUMP_SPEED; p.onGround = false; }
  }

  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  if (fwd || side) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const wish = normalize([c * fwd - s * side, s * fwd + c * side, 0]);
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? MAX_SPEED * 0.5 : MAX_SPEED;
    accelerate(p, wish, p.onGround ? speed : AIR_SPEED, ACCELERATE * speed * dt);
  }
  if (!p.onGround) p.vel = addScaled(p.vel, [0, 0, 1], -GRAVITY * dt);

  stepMove(hull, p, dt);

  // The eye follows the feet, but catches up smoothly after a step (step 17 did the same).
  const target = p.pos[2] + EYE_HEIGHT;
  p.eyeZ = p.onGround ? p.eyeZ + (target - p.eyeZ) * Math.min(1, 14 * dt) : target;
  p.eyeZ = Math.max(target - MAX_STEP, Math.min(target + MAX_STEP, p.eyeZ));
}

/** Puts the camera in the player's head. The camera's yaw drives the player, so looking works as before. */
function playerCamera(p, cam) {
  cam.pos = [p.pos[0], p.pos[1], p.eyeZ];
  aimCamera(cam);
}
