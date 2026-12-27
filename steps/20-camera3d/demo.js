'use strict';
// Step 20 demos: the camera's three axes from outside, and a wireframe room to fly through.

// ------------------------------------------------------------ demo 1: three axes

(function axesDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('a-canvas'));
  const ui = controls(['a-yaw', 'a-pitch', 'a-side', 'a-height']);
  const readout = document.getElementById('a-readout');
  const outside = orbitCamera(canvas, w, h, [1, 0, 0.5], 6.5, -1.1, -0.42, () => draw());
  const INSET = { x: 10, y: 10, w: 166, h: 104 };
  const cam = createCamera([0, 0, 0], 0, 0, INSET.w, INSET.h);

  function draw() {
    cam.yaw = ui['a-yaw'] * Math.PI / 180;
    cam.pitch = ui['a-pitch'] * Math.PI / 180;
    aimCamera(cam);
    const q = [2.5, ui['a-side'], ui['a-height']];
    const c = toCamera(cam, q), [u, up, v] = c;

    clear(ctx, w, h);
    for (let i = -3; i <= 4; i++) {              // the map, one unit below the eye
      line3(ctx, outside, [i, -3, -1], [i, 3, -1], C.grid);
      if (i <= 3) line3(ctx, outside, [-3, i, -1], [4, i, -1], C.grid);
    }
    line3(ctx, outside, q, [q[0], q[1], -1], C.axis, 1, [2, 4]);   // the point's shadow on the map
    const tx = cam.w / 2 / cam.f, ty = cam.h / 2 / cam.f;
    const corner = (a, b) => add(cam.fwd, add(scale(cam.right, a * tx), scale(cam.up, b * ty)));
    const win = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => corner(a, b));
    for (const p of win) line3(ctx, outside, cam.pos, p, 'rgba(255,209,102,0.35)');
    polygon3(ctx, outside, win, 'rgba(255,209,102,0.10)', C.player);

    const p1 = scale(cam.fwd, v), p2 = addScaled(p1, cam.right, u);
    line3(ctx, outside, cam.pos, p1, C.dir, 1.5, [5, 4]);
    line3(ctx, outside, p1, p2, C.plane, 1.5, [5, 4]);
    line3(ctx, outside, p2, q, C.ray, 1.5, [5, 4]);
    arrow3(ctx, outside, cam.pos, cam.fwd, C.dir, 2.5);
    arrow3(ctx, outside, cam.pos, cam.right, C.plane, 2.5);
    arrow3(ctx, outside, cam.pos, cam.up, C.ray, 2.5);
    label3(ctx, outside, 'fwd', cam.fwd, C.dir);
    label3(ctx, outside, 'right', cam.right, C.plane);
    label3(ctx, outside, 'up', cam.up, C.ray);
    const dotAt = project(outside, toCamera(outside, q));
    disc(ctx, dotAt.x, dotAt.y, 5, C.hit);
    label(ctx, 'q', dotAt.x + 9, dotAt.y, C.hit);
    const eye = project(outside, toCamera(outside, cam.pos));
    disc(ctx, eye.x, eye.y, 5, C.player);

    // The inset: the camera's own picture.
    ctx.save();
    ctx.translate(INSET.x, INSET.y);
    ctx.beginPath();
    ctx.rect(0, 0, INSET.w, INSET.h);
    ctx.clip();
    clear(ctx, INSET.w, INSET.h, '#0d0f13');
    for (let i = -8; i <= 8; i++) {
      line3(ctx, cam, [i, -8, -1], [i, 8, -1], C.axis);
      line3(ctx, cam, [-8, i, -1], [8, i, -1], C.axis);
    }
    let where = 'behind the eye: not on screen';
    if (v > 0) {
      const s = project(cam, c);
      disc(ctx, s.x, s.y, 4, C.hit);
      // The readout talks about a 320 × 200 screen; the inset is smaller.
      const x = 160 + 160 * u / v, y = 100 - 160 * up / v;
      where = `x = 160 + 160·u/v = ${x.toFixed(1)}   y = 100 − 160·w/v = ${y.toFixed(1)}` +
        (x < 0 || x >= 320 || y < 0 || y >= 200 ? '   (off the screen)' : '');
    }
    ctx.restore();
    ctx.strokeStyle = C.player;
    ctx.lineWidth = 1;
    ctx.strokeRect(INSET.x, INSET.y, INSET.w, INSET.h);

    const row = (name, a) => `${name} = (${a.map((k) => fmt(k)).join(', ')})`;
    readout.textContent =
      `${row('right', cam.right)}   u = right · (q − pos) = ${fmt(u)}\n` +
      `${row('up   ', cam.up)}   w = up · (q − pos)    = ${fmt(up)}\n` +
      `${row('fwd  ', cam.fwd)}   v = fwd · (q − pos)   = ${fmt(v)}\n` + where;
  }
  for (const id of ['a-yaw', 'a-pitch', 'a-side', 'a-height']) document.getElementById(id).addEventListener('input', draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: wireframe room

/** The 12 edges of a box. */
function boxEdges([x0, y0, z0], [x1, y1, z1], color) {
  const edges = [];
  for (const y of [y0, y1]) for (const z of [z0, z1]) edges.push([[x0, y, z], [x1, y, z], color]);
  for (const x of [x0, x1]) for (const z of [z0, z1]) edges.push([[x, y0, z], [x, y1, z], color]);
  for (const x of [x0, x1]) for (const y of [y0, y1]) edges.push([[x, y, z0], [x, y, z1], color]);
  return edges;
}

/** A pyramid: a square at the bottom, joined to one point at the top. */
function pyramidEdges(cx, cy, r, z0, z1, color) {
  const base = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [cx + x, cy + y, z0]);
  return base.flatMap((p, i) => [[p, base[(i + 1) % 4], color], [p, [cx, cy, z1], color]]);
}

const EDGES = [
  ...boxEdges([0, 0, 0], [10, 8, 4], C.wallEdge),               // the room
  ...boxEdges([0, 0, 0], [2, 8, 2], C.ySide),                   // two ledges…
  ...boxEdges([8, 0, 0], [10, 8, 2], C.ySide),
  ...boxEdges([2, 3.5, 1.75], [8, 4.5, 2], C.player),           // …and a bridge between them
  ...boxEdges([4, 6, 0], [4.6, 6.6, 4], C.ray),                 // a column
  ...pyramidEdges(6.5, 1.6, 0.9, 0, 1.6, C.plane),
];
for (let i = 1; i < 10; i++) EDGES.push([[i, 0, 0], [i, 8, 0], C.grid]);   // a grid on the floor
for (let i = 1; i < 8; i++) EDGES.push([[0, i, 0], [10, i, 0], C.grid]);

(function wireDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('g-view'));
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-fov', 'g-clip']);
  const readout = document.getElementById('g-readout');
  const cam = createCamera([3, 7.3, 1.4], -0.9, 0.05, w, h);
  mouseLook(canvas, cam);

  animate((dt) => {
    flyCamera(cam, keys, dt);
    cam.f = (w / 2) / Math.tan(ui['g-fov'] * Math.PI / 360);
    clear(ctx, w, h);
    let behind = 0;
    for (const [a, b, color] of EDGES) {
      if (toCamera(cam, a)[2] < LINE_NEAR || toCamera(cam, b)[2] < LINE_NEAR) behind++;
      if (ui['g-clip']) { line3(ctx, cam, a, b, color, 1.3); continue; }
      const s = project(cam, toCamera(cam, a)), t = project(cam, toCamera(cam, b));    // wrong on purpose
      line(ctx, s.x, s.y, t.x, t.y, color, 1.3);
    }
    readout.textContent =
      `eye (${cam.pos.map((k) => k.toFixed(2)).join(', ')})   yaw ${(cam.yaw * 180 / Math.PI).toFixed(0)}°   pitch ${(cam.pitch * 180 / Math.PI).toFixed(0)}°   f = ${cam.f.toFixed(0)} pixels\n` +
      `${EDGES.length} edges, ${behind} with an end behind the near plane`;
  });
})();
