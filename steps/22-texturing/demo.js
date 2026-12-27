'use strict';
// Step 22 demos: which pixels a polygon covers, one wall textured three ways, and a room to fly in.

// ------------------------------------------------------------ demo 1: pixel centres

(function coverDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('p-canvas'));
  const readout = document.getElementById('p-readout');
  const view = makeView(20);
  const W = w / 20, H = h / 20;
  const handle = (x, y) => ({ x, y, constrain(o) { o.x = Math.max(0.3, Math.min(W - 0.3, o.x)); o.y = Math.max(0.3, Math.min(H - 0.3, o.y)); } });
  const A = handle(5, 1.6), B = handle(25.5, 3.7), D = handle(16.6, 12.6), E = handle(3.4, 10.2);

  function draw() {
    // Two triangles sharing the edge A–D. Clockwise order can be lost by dragging, so restore it.
    const tris = [[A, B, D], [A, D, E]].map((t) =>
      (t[1].x - t[0].x) * (t[2].y - t[0].y) - (t[1].y - t[0].y) * (t[2].x - t[0].x) < 0 ? [...t].reverse() : t);
    clear(ctx, w, h);
    const hits = new Uint8Array(W * H);
    const rows = tris.map((t, k) => {
      const [y0, y1] = scanPolygon(t, W, H);
      ctx.fillStyle = k ? 'rgba(76,201,240,0.45)' : 'rgba(248,150,30,0.5)';
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = spanLeft[y]; x < spanRight[y]; x++) {
        ctx.fillRect(view.sx(x), view.sy(y), 20, 20);
        hits[y * W + x]++;
        n++;
      }
      return n;
    });
    drawGrid(ctx, view, w, h, '#2c313c');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) disc(ctx, view.sx(x + 0.5), view.sy(y + 0.5), 1.4, hits[y * W + x] ? C.hit : C.axis);
    tris.forEach((t, k) => t.forEach((p, i) => {
      const q = t[(i + 1) % 3];
      line(ctx, view.sx(p.x), view.sy(p.y), view.sx(q.x), view.sy(q.y), k ? C.ray : C.xSide, 2);
    }));
    for (const p of [A, B, D, E]) disc(ctx, view.sx(p.x), view.sy(p.y), 6, C.player);
    readout.textContent = `${rows[0]} + ${rows[1]} pixels, ${hits.filter((k) => k > 1).length} drawn by both triangles`;
  }
  enableDrag(canvas, view, [A, B, D, E], draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: one wall

(function wallDemo() {
  const screen = createScreen(document.getElementById('w-view'));
  const exact = { ...screen, pixels: new Uint32Array(screen.w * screen.h), stats: { pixels: 0, divides: 0 } };
  const ui = controls(['w-mode', 'w-step', 'w-turn', 'w-tilt']);
  const readout = document.getElementById('w-readout');

  function draw() {
    const cam = createCamera([0, 0, 1], (ui['w-turn'] - 90) * Math.PI / 180, ui['w-tilt'] * Math.PI / 180);
    const points = [[-6, -1.3, 0], [6, -1.3, 0], [6, -1.3, 2], [-6, -1.3, 2]].reverse();
    const face = makeFace(points, planeFromPoints(...points), 'brick');
    face.light = 256;
    const frustum = frustumPlanes(cam), sky = rgb(20, 22, 27);
    screen.clear(sky);
    exact.pixels.fill(sky);
    const mode = ui['w-mode'];
    drawFace(screen, cam, face, frustum, { affine: mode === 'affine', step: mode === 'exact' ? 1 : ui['w-step'] });
    drawFace(exact, cam, face, frustum, { step: 1 });
    screen.present();
    let wrong = 0;
    for (let i = 0; i < screen.pixels.length; i++) if (screen.pixels[i] !== exact.pixels[i]) wrong++;
    const { pixels, divides } = screen.stats;
    readout.textContent = `${pixels} pixels, ` +
      (mode === 'affine' ? 'no perspective division' : `${divides} divisions (one for every ${(pixels / divides).toFixed(1)} pixels)`) +
      `\n${(100 * wrong / pixels).toFixed(1)}% of them show a different texel colour from the exact version`;
  }
  for (const id of ['w-mode', 'w-step', 'w-turn', 'w-tilt']) document.getElementById(id).addEventListener('input', draw);
  draw();
})();

// ------------------------------------------------------------ demo 3: inside a house

/** A house from the inside: floor, two walls, two gable ends with five corners, two roof slopes. */
const HOUSE = (() => {
  const profile = [[0, 0], [0, 1.6], [3, 3.6], [6, 1.6], [6, 0]];    // (y, z) of the outline
  const at = (x) => profile.map(([y, z]) => [x, y, z]);
  const near = at(0), far = at(9), faces = [];
  const addFace = (points, tex) => faces.push(makeFace(points, planeFromPoints(...points), tex));
  addFace([...near].reverse(), 'blue');
  addFace(far, 'blue');
  const textures = ['sand', 'ceil', 'ceil', 'sand', 'floor'];
  profile.forEach((_, i) => {
    const j = (i + 1) % profile.length;
    addFace([near[i], near[j], far[j], far[i]], textures[i]);
  });
  return faces;
})();

(function houseDemo() {
  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-affine']);
  const readout = document.getElementById('g-readout');
  const cam = createCamera([1.5, 4.6, 1], -0.35, 0.1);
  mouseLook(canvas, cam);
  animate((dt) => {
    const before = cam.pos;
    flyCamera(cam, keys, dt);
    // Stay inside: the room is convex, so it's enough to be in front of every wall.
    if (HOUSE.some((f) => distance(f.plane, cam.pos) < 0.2)) cam.pos = before;
    const t0 = performance.now();
    screen.clear();
    const frustum = frustumPlanes(cam);
    for (const face of HOUSE) drawFace(screen, cam, face, frustum, { affine: ui['g-affine'] });
    const ms = performance.now() - t0;
    screen.present();
    readout.textContent = `${screen.stats.pixels} pixels written on a screen of ${screen.w * screen.h}, ${ms.toFixed(2)} ms`;
  });
})();
