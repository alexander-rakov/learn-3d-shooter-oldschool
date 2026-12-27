'use strict';
// Step 26 demo: the level with baked light, a lamp to move about, and a look at the surface you're facing.

/** '#rrggbb' for a packed pixel. */
function css(c) {
  return '#' + [c & 0xFF, (c >>> 8) & 0xFF, (c >>> 16) & 0xFF].map((v) => v.toString(16).padStart(2, '0')).join('');
}

(function lightDemo() {
  const level = compileLevel(LEVEL_BRUSHES);
  const hull = buildHull(LEVEL_BRUSHES, PLAYER_MIN, PLAYER_MAX);
  // The last lamp is the one you can move.
  const YOURS = { pos: [5, 2.6, 1.2], power: 0.9, radius: 6 };
  const t0 = performance.now();
  bakeLevel(level, [...LEVEL_LIGHTS, YOURS]);
  const bakeMs = performance.now() - t0;
  const luxels = level.faces.reduce((n, f) => n + f.lightmap.light.length, 0);
  const mine = level.lamps[level.lamps.length - 1];

  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const mm = setupCanvas(document.getElementById('g-map')), mmView = makeView(10.4, 4, 26);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-mode', 'g-height', 'g-power', 'g-others', 'g-flicker', 'g-mouse']);
  const readout = document.getElementById('g-readout');
  const player = createPlayer([...PLAYER_START.pos], PLAYER_START.yaw);
  const cam = createCamera([0, 0, 0], PLAYER_START.yaw, 0);
  mouseLook(canvas, cam, () => ui['g-mouse']);
  document.getElementById('g-mouse').addEventListener('change', () => document.exitPointerLock());

  // Dragging the lamp on the map, or changing its sliders, bakes it again: one lamp, not all of them.
  let rebake = false, rebakeMs = 0;
  const handle = { x: mine.pos[0], y: mine.pos[1] };
  enableDrag(mm.canvas, mmView, [handle], () => { rebake = true; });
  for (const id of ['g-height', 'g-power']) document.getElementById(id).addEventListener('input', () => { rebake = true; });
  document.getElementById('g-others').addEventListener('change', () => {
    for (const lamp of level.lamps) if (lamp !== mine) dimLamp(level, lamp, ui['g-others'] ? 1 : 0);
  });

  let flicker = 1, flickerIn = 0;
  animate((dt) => {
    if (rebake) {
      rebake = false;
      mine.pos = [handle.x, handle.y, ui['g-height']];
      mine.power = ui['g-power'];
      const t = performance.now();
      bakeLamp(level, mine);
      rebakeMs = performance.now() - t;
    }
    // Ten times a second, like Quake's light styles.
    flickerIn -= dt;
    if (flickerIn <= 0) {
      flickerIn = 0.1;
      const next = ui['g-flicker'] ? 0.4 + 0.6 * Math.random() : 1;
      if (next !== flicker) { flicker = next; dimLamp(level, mine, flicker); }
    }
    if (surfaceMode !== ui['g-mode']) { surfaceMode = ui['g-mode']; flushSurfaces(level); }

    lookKeys(cam, keys, dt);
    player.yaw = cam.yaw;
    movePlayer(hull, player, keys, dt);
    playerCamera(player, cam);
    surfaceStats.built = 0;
    const t1 = performance.now();
    renderWorld(screen, cam, level);
    const ms = performance.now() - t1;
    screen.present();

    clear(mm.ctx, mm.w, mm.h);
    drawLevelMap(mm.ctx, mmView, level, cam.pos[2]);
    for (const l of level.lamps) disc(mm.ctx, mmView.sx(l.pos[0]), mmView.sy(l.pos[1]), 2.5, 'rgba(255,220,150,0.7)');
    disc(mm.ctx, mmView.sx(handle.x), mmView.sy(handle.y), 6, '#ffdc96');
    label(mm.ctx, 'your lamp', mmView.sx(handle.x) + 9, mmView.sy(handle.y), '#ffdc96', 'left', 'middle', 10);
    drawEye(mm.ctx, mmView, cam);

    const face = drawFacing();
    const cached = level.faces.filter((f) => f.surface).reduce((n, f) => n + f.surface.texels.length, 0);
    readout.textContent =
      `baked ${luxels} light samples × ${level.lamps.length} lamps in ${bakeMs.toFixed(0)} ms; your lamp alone: ${rebakeMs ? rebakeMs.toFixed(0) + ' ms' : 'move it and see'}\n` +
      `surfaces built this frame: ${surfaceStats.built}, kept in the cache: ${(cached / 1024).toFixed(0)} KB, frame ${ms.toFixed(2)} ms\n` +
      (face ? `you're facing a surface of ${face.surface.w} × ${face.surface.h} texels, lit by ${face.lightmap.w} × ${face.lightmap.h} samples` : '');
  });

  // ---- the surface in the middle of the view: texture, light samples and the two combined
  const sc = setupCanvas(document.getElementById('g-surface'));
  const piece = document.createElement('canvas');

  /** The face a point lies on: in its plane, and on the inner side of all its edges. */
  function faceAt(p) {
    return level.faces.find((f) => Math.abs(distance(f.plane, p)) < 0.01 && f.points.every((a, i) => {
      const b = f.points[(i + 1) % f.points.length];
      return dot(cross(sub(b, a), sub(p, a)), f.plane.n) >= -1e-6;
    }));
  }

  function drawFacing() {
    const { ctx, w, h } = sc;
    clear(ctx, w, h);
    const hit = trace(level.root, cam.pos, addScaled(cam.pos, cam.fwd, 60));
    const face = hit.normal && faceAt(hit.pos);
    if (!face || !face.surface) return null;
    const { lightmap, surface } = face, W = surface.w, H = surface.h;
    const size = 190, k = Math.min(size / W, size / H);
    piece.width = W;
    piece.height = H;
    const pctx = piece.getContext('2d'), image = pctx.createImageData(W, H), px = new Uint32Array(image.data.buffer);
    ctx.imageSmoothingEnabled = false;
    const show = (i, title) => {
      pctx.putImageData(image, 0, 0);
      const x = 12 + i * 212;
      ctx.drawImage(piece, x, 24, W * k, H * k);
      label(ctx, title, x, 12, C.text);
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = PALETTE[face.tex[((y + lightmap.texT & 63) << 6) | (x + lightmap.texS & 63)]];
    show(0, 'texture');
    label(ctx, '×', 207, 24 + H * k / 2, C.text, 'center');
    // One square per light sample, centred on it.
    ctx.save();
    ctx.beginPath();
    ctx.rect(224, 24, W * k, H * k);
    ctx.clip();
    for (let y = 0; y < lightmap.h; y++) for (let x = 0; x < lightmap.w; x++) {
      const v = Math.round(255 * Math.min(1, lightmap.light[y * lightmap.w + x]));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(224 + (x - 0.5) * LUXEL * k, 24 + (y - 0.5) * LUXEL * k, LUXEL * k + 1, LUXEL * k + 1);
    }
    ctx.restore();
    label(ctx, 'light samples', 224, 12, C.text);
    label(ctx, '=', 419, 24 + H * k / 2, C.text, 'center');
    for (let i = 0; i < px.length; i++) px[i] = PALETTE[surface.texels[i]];
    show(2, 'surface');
    return face;
  }
})();
