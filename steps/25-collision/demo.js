'use strict';
// Step 25 demos: growing brushes by the player's size, then walking the level.

// ------------------------------------------------------------ demo 1: a box against brushes = a point against bigger brushes

(function hullDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('h-canvas'));
  const ui = controls(['h-grow', 'h-size']);
  const readout = document.getElementById('h-readout');
  const view = makeView(64);
  const keep = (o) => { o.x = Math.max(0.1, Math.min(9.9, o.x)); o.y = Math.max(0.1, Math.min(4.9, o.y)); };
  const from = { x: 1, y: 3.6, constrain: keep }, to = { x: 9, y: 2, constrain: keep };
  // Seen from above. A wedge is a box with one corner sliced off.
  const BRUSHES = [
    box([3.2, 0.5, 0], [4.2, 2.2, 1], 'stone'),
    cutBrush(box([5.4, 1.6, 0], [7.4, 3.8, 1], 'stone'), [5.4, 3, 0], [5.4, 3, 1], [6.8, 1.6, 0], 'stone'),
    column(3.3, 4.1, 0.45, 6, 0, 1, 'stone'),
  ];
  /** A brush's outline from above: its upward face. */
  const outline = (b) => brushPolygons(b).find((f) => f.plane.n[2] > 0.5).points;
  const path = (points) => {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, view.sx(p[0]), view.sy(p[1])));
    ctx.closePath();
  };

  function draw() {
    const r = ui['h-size'] / 2, min = [-r, -r, 0], max = [r, r, 0];
    const grown = BRUSHES.map((b) => growBrush(b, min, max));
    const a = [from.x, from.y, 0.5], b = [to.x, to.y, 0.5];
    const hull = compileLevel(grown).root, inside = leafAt(hull, a).solid;
    const t = trace(hull, a, b);

    clear(ctx, w, h);
    drawGrid(ctx, view, w, h);
    if (ui['h-grow']) for (const g of grown) { path(outline(g)); ctx.fillStyle = 'rgba(76,201,240,0.15)'; ctx.fill(); ctx.strokeStyle = C.ray; ctx.lineWidth = 1; ctx.stroke(); }
    for (const g of BRUSHES) { path(outline(g)); ctx.fillStyle = C.wall; ctx.fill(); ctx.strokeStyle = C.wallEdge; ctx.stroke(); }

    const square = (p, color, dash = []) => {
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(view.sx(p[0] - r), view.sy(p[1] - r), 2 * r * 64, 2 * r * 64);
      ctx.setLineDash([]);
    };
    line(ctx, view.sx(a[0]), view.sy(a[1]), view.sx(b[0]), view.sy(b[1]), C.dim, 1, [4, 4]);
    line(ctx, view.sx(a[0]), view.sy(a[1]), view.sx(t.pos[0]), view.sy(t.pos[1]), C.player, 2.5);
    square(a, C.player);
    square(b, C.dim, [3, 3]);
    if (!inside) square(t.pos, C.plane);
    if (t.normal) arrow(ctx, view.sx(t.pos[0]), view.sy(t.pos[1]), view.sx(t.pos[0] + t.normal[0] * 0.7), view.sy(t.pos[1] + t.normal[1] * 0.7), C.dir, 2);
    disc(ctx, view.sx(from.x), view.sy(from.y), 5, C.player);
    disc(ctx, view.sx(to.x), view.sy(to.y), 5, C.dim);
    readout.textContent = inside ? 'the start is inside a grown brush: the box overlaps something'
      : t.normal ? `stopped after ${(t.fraction * 100).toFixed(1)}% of the way, by a plane with normal (${t.normal.slice(0, 2).map((v) => fmt(v)).join(', ')})`
      : 'nothing in the way';
  }
  enableDrag(canvas, view, [from, to], draw);
  for (const id of ['h-grow', 'h-size']) document.getElementById(id).addEventListener('input', draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: walking

(function walkDemo() {
  const level = compileLevel(LEVEL_BRUSHES);
  const hull = buildHull(LEVEL_BRUSHES, PLAYER_MIN, PLAYER_MAX);
  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const mm = setupCanvas(document.getElementById('g-map')), mmView = makeView(10.4, 4, 26);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-ghost', 'g-mouse']);
  const readout = document.getElementById('g-readout');
  const player = createPlayer([...PLAYER_START.pos], PLAYER_START.yaw);
  const cam = createCamera([0, 0, 0], PLAYER_START.yaw, 0);
  mouseLook(canvas, cam, () => ui['g-mouse']);
  document.getElementById('g-mouse').addEventListener('change', () => document.exitPointerLock());
  let ghost = false, best = 0;

  animate((dt) => {
    if (ui['g-ghost']) flyCamera(cam, keys, dt);
    else {
      if (ghost) {                      // landing: put the feet below the eye, if there's room
        const feet = sub(cam.pos, [0, 0, EYE_HEIGHT]);
        player.pos = leafAt(hull, feet).solid ? [...PLAYER_START.pos] : feet;
        player.vel = [0, 0, 0];
      }
      lookKeys(cam, keys, dt);
      player.yaw = cam.yaw;
      movePlayer(hull, player, keys, dt);
      playerCamera(player, cam);
    }
    ghost = ui['g-ghost'];
    renderWorld(screen, cam, level);
    screen.present();

    clear(mm.ctx, mm.w, mm.h);
    drawLevelMap(mm.ctx, mmView, level, cam.pos[2]);
    drawEye(mm.ctx, mmView, cam);

    const speed = Math.hypot(player.vel[0], player.vel[1]);
    best = Math.max(best, speed);
    readout.textContent = ghost ? 'flying through everything' :
      `feet at (${player.pos.map((v) => v.toFixed(2)).join(', ')})   ${player.onGround ? 'on the ground' : 'in the air'}\n` +
      `speed ${speed.toFixed(2)} (fastest so far ${best.toFixed(2)}; running is ${MAX_SPEED})   falling ${(-player.vel[2]).toFixed(2)}`;
  });
})();
