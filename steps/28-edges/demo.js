'use strict';
// Step 28 demos: one row of the screen taken apart, then the finished level.

const LEVEL = compileSealed(LEVEL_BRUSHES, add(PLAYER_START.pos, [0, 0, EYE_HEIGHT]));
computePVS(LEVEL);
bakeLevel(LEVEL, LEVEL_LIGHTS);
const HULL = buildHull(LEVEL_BRUSHES, PLAYER_MIN, PLAYER_MAX);

/** A colour for a surface that's easy to tell from its neighbours. */
function surfaceColor(id, alpha = 1) { return `hsla(${(id * 137.5) % 360},60%,${45 + (id * 7) % 20}%,${alpha})`; }

// ------------------------------------------------------------ demo 1: one row

(function rowDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('r-canvas'));
  const ui = controls(['r-row', 'r-turn']);
  const readout = document.getElementById('r-readout');
  const small = document.createElement('canvas');
  small.width = 320;
  small.height = 200;
  const screen = createScreen(small);
  const VIEW = { x: 0, y: 0, w: 640, h: 400 }, BARS = 424;

  function draw() {
    const cam = createCamera([4.4, 7.2, 1], ui['r-turn'] * Math.PI / 180, 0.1);
    const row = ui['r-row'];
    const { edges, spans, surfaces, row: watched } = renderEdges(screen, cam, LEVEL, { watchRow: row });
    screen.present();
    clear(ctx, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    const y = VIEW.y + (row + 0.5) * 2;
    line(ctx, 0, y, w, y, '#fff', 1.5);

    // Below: every surface the row crosses, as a bar from where it opens to where it closes, nearest at the bottom.
    const open = new Map(), bars = [];
    for (const e of watched.edges) {
      if (e.opens) open.set(e.surface, e.x);
      else bars.push({ surface: e.surface, x0: open.get(e.surface) ?? 0, x1: e.x });
    }
    bars.sort((a, b) => b.surface.order - a.surface.order);
    const bh = Math.min(13, 130 / Math.max(1, bars.length));
    bars.forEach((b, i) => {
      const by = BARS + i * bh;
      ctx.fillStyle = surfaceColor(b.surface.face.id, 0.35);
      ctx.fillRect(b.x0 * 2, by, (b.x1 - b.x0) * 2, bh - 2);
      for (const s of watched.spans) {
        if (s.surface !== b.surface) continue;
        ctx.fillStyle = surfaceColor(b.surface.face.id);
        ctx.fillRect(s.x0 * 2, by, (s.x1 - s.x0) * 2, bh - 2);
      }
    });
    const by = BARS + 140;
    for (const s of watched.spans) {
      ctx.fillStyle = surfaceColor(s.surface.face.id);
      ctx.fillRect(s.x0 * 2, by, (s.x1 - s.x0) * 2 - 1, 16);
      line(ctx, s.x0 * 2, y, s.x0 * 2, by + 16, 'rgba(255,255,255,0.18)');
    }
    readout.textContent =
      `row ${row}: ${watched.edges.length} edges, ${bars.length} surfaces, ${watched.spans.length} spans\n` +
      `whole frame: ${edges} edges, ${surfaces} surfaces visible, ${spans} spans, ${screen.stats.pixels} pixels`;
  }
  for (const id of ['r-row', 'r-turn']) document.getElementById(id).addEventListener('input', draw);
  const pick = (e) => {
    const p = canvasPoint(canvas, e);
    if (p.y < VIEW.h && (e.type === 'pointerdown' || e.buttons)) { ui['r-row'] = Math.max(0, Math.min(199, Math.floor(p.y / 2))); draw(); }
  };
  canvas.addEventListener('pointerdown', pick);
  canvas.addEventListener('pointermove', pick);
  draw();
})();

// ------------------------------------------------------------ demo 2: everything together

(function finaleDemo() {
  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const mm = setupCanvas(document.getElementById('g-map')), mmView = makeView(10.4, 4, 26);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-how', 'g-flat', 'g-mouse']);
  const readout = document.getElementById('g-readout');
  const cam = createCamera([0, 0, 0], PLAYER_START.yaw, 0);
  mouseLook(canvas, cam, () => ui['g-mouse']);
  document.getElementById('g-mouse').addEventListener('change', () => document.exitPointerLock());
  let player, gems, clock, left;

  function restart() {
    player = createPlayer([...PLAYER_START.pos], PLAYER_START.yaw);
    gems = createGems();
    cam.yaw = PLAYER_START.yaw;
    cam.pitch = 0;
    clock = 0;
    left = gems.length;
  }
  restart();

  // One lamp, on the stairs to the crypt, is broken. Its rhythm is a string, as in Quake.
  const broken = LEVEL.lamps[3], RHYTHM = 'mmamammmmommamammamma';
  let beat = -1;

  animate((dt, time) => {
    if (keys.has('KeyR')) restart();
    const now = Math.floor(time * 10) % RHYTHM.length;
    if (now !== beat) {
      beat = now;
      const k = (RHYTHM.charCodeAt(beat) - 97) / 12;        // a = 0, m = 1
      if (k !== broken.dim) dimLamp(LEVEL, broken, k);
    }
    lookKeys(cam, keys, dt);
    player.yaw = cam.yaw;
    movePlayer(HULL, player, keys, dt);
    playerCamera(player, cam);
    left = takeGems(gems, player);
    if (left && (clock || magnitude(player.vel) > 0.5)) clock += dt;

    surfaceStats.built = 0;
    const t0 = performance.now();
    const edges = ui['g-how'] === 'edges';
    const stats = edges ? renderEdges(screen, cam, LEVEL) : { faces: renderWorld(screen, cam, LEVEL).length };
    const { tested, pixels } = screen.stats;                // the level alone, before the gems
    if (ui['g-flat']) showSpans(screen, cam);
    drawGems(screen, cam, gems, time);
    const ms = performance.now() - t0;
    screen.present();

    clear(mm.ctx, mm.w, mm.h);
    drawLevelMap(mm.ctx, mmView, LEVEL, cam.pos[2]);
    for (const g of gems) if (!g.taken) disc(mm.ctx, mmView.sx(g.pos[0]), mmView.sy(g.pos[1]), 3, '#ffbe3c');
    drawEye(mm.ctx, mmView, cam);

    const area = screen.w * screen.h;
    readout.textContent =
      (left ? `${left} gem${left > 1 ? 's' : ''} left` : `all gems found in ${clock.toFixed(1)} seconds! R to start again`) +
      `   ${left ? clock.toFixed(1) + ' s' : ''}   speed ${Math.hypot(player.vel[0], player.vel[1]).toFixed(1)}\n` +
      (edges ? `${stats.edges} edges → ${stats.surfaces} visible surfaces in ${stats.spans} spans` : `${stats.faces} faces`) +
      `, ${surfaceStats.built} surfaces built, ${ms.toFixed(2)} ms\n` +
      (edges ? `${(pixels / area).toFixed(2)} × the screen drawn, no depth compared (gems aside)`
        : `${(tested / area).toFixed(2)} × the screen tested against the z-buffer, ${(pixels / area).toFixed(2)} × drawn`);
  });

  /** Paints every span in its surface's colour, over the finished picture. */
  function showSpans(target, camera) {
    const sketch = { ...target, stats: { tested: 0, pixels: 0 }, clear() {} };
    // Draw the same frame with one-texel surfaces, like the gems'.
    const saved = LEVEL.faces.map((f) => f.surface);
    LEVEL.faces.forEach((f) => {
      f.surface = { w: 1, h: 1, texels: [(f.id * 73 + 19) % 255 + 1] };
    });
    renderEdges(sketch, camera, LEVEL);
    LEVEL.faces.forEach((f, i) => { f.surface = saved[i]; });
  }
})();
