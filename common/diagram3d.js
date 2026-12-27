'use strict';
/*
 * Scaffolding for Part 5's demos: drawing lines, polygons and arrows in 3D
 * on a normal canvas, looking at a scene from outside, and a map of a level
 * from above. Uses math3d.js and camera.js from the step's own folder.
 */

const LINE_NEAR = 0.02;

/** A line between two world points, as seen by `cam`. The part behind the camera is cut off (step 16). */
function line3(ctx, cam, a, b, color, width = 1, dash = null) {
  let p = toCamera(cam, a), q = toCamera(cam, b);
  if (p[2] < LINE_NEAR && q[2] < LINE_NEAR) return;
  if (p[2] < LINE_NEAR) p = lerp(p, q, (LINE_NEAR - p[2]) / (q[2] - p[2]));
  else if (q[2] < LINE_NEAR) q = lerp(q, p, (LINE_NEAR - q[2]) / (p[2] - q[2]));
  const s = project(cam, p), t = project(cam, q);
  line(ctx, s.x, s.y, t.x, t.y, color, width, dash);
}

/** An arrow from a along the vector v. */
function arrow3(ctx, cam, a, v, color, width = 2) {
  const p = toCamera(cam, a), q = toCamera(cam, add(a, v));
  if (p[2] < LINE_NEAR || q[2] < LINE_NEAR) return;
  const s = project(cam, p), t = project(cam, q);
  arrow(ctx, s.x, s.y, t.x, t.y, color, width);
}

/** A polygon, filled and/or outlined. Skipped if any corner is behind the camera. */
function polygon3(ctx, cam, points, fill, stroke = null, width = 1) {
  const pts = points.map((p) => toCamera(cam, p));
  if (pts.length < 2 || pts.some((p) => p[2] < LINE_NEAR)) return;
  ctx.beginPath();
  pts.forEach((p, i) => { const s = project(cam, p); (i ? ctx.lineTo : ctx.moveTo).call(ctx, s.x, s.y); });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

/** Text next to a world point. */
function label3(ctx, cam, text, p, color, dx = 8, dy = 0) {
  const q = toCamera(cam, p);
  if (q[2] < LINE_NEAR) return;
  const s = project(cam, q);
  label(ctx, text, s.x + dx, s.y + dy, color);
}

/** A camera circling `target` at a fixed distance; drag the canvas to go round. */
function orbitCamera(canvas, w, h, target, dist, yaw, pitch, onChange = () => {}) {
  const cam = createCamera([0, 0, 0], yaw, pitch, w, h, 50);
  const place = () => { aimCamera(cam); cam.pos = addScaled(target, cam.fwd, -dist); onChange(); };
  let dragging = false;
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    cam.yaw += e.movementX * 0.008;
    cam.pitch -= e.movementY * 0.008;
    place();
  });
  const end = () => { dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  aimCamera(cam);
  cam.pos = addScaled(target, cam.fwd, -dist);
  return cam;
}

/**
 * A compiled level from above: everything you could stand on, up to a little
 * above `eyeZ`, lower floors darker. colorOf(face) can override the colour.
 */
function drawLevelMap(ctx, view, level, eyeZ, colorOf = null) {
  const floors = level.faces.filter((f) => f.plane.n[2] > 0.3 && Math.min(...f.points.map((p) => p[2])) < eyeZ + 0.1);
  floors.sort((a, b) => a.points[0][2] - b.points[0][2]);
  for (const f of floors) {
    ctx.beginPath();
    f.points.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, view.sx(p[0]), view.sy(p[1])));
    ctx.closePath();
    const k = Math.round(34 + 9 * (centroid(f.points)[2] + 1.5));
    ctx.fillStyle = (colorOf && colorOf(f)) || `rgb(${k},${k + 6},${k + 16})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,122,150,0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

/** The camera on such a map: a dot, the view cone and the view direction. */
function drawEye(ctx, view, cam) {
  const x = view.sx(cam.pos[0]), y = view.sy(cam.pos[1]);
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), k = cam.w / 2 / cam.f;
  for (const sgn of [-1, 1]) line(ctx, x, y, x + (c - sgn * s * k) * 400, y + (s + sgn * c * k) * 400, 'rgba(76,201,240,0.35)');
  disc(ctx, x, y, 4, C.player);
  arrow(ctx, x, y, x + c * 16, y + s * 16, C.dir, 2, 6);
}
