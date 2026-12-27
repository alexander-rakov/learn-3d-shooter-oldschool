'use strict';
// Step 27 demos: what can be seen through two portals, then the level with its potentially visible sets.

// ------------------------------------------------------------ demo 1: looking through two openings

(function portalDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('s-canvas'));
  const readout = document.getElementById('s-readout');
  const view = makeView(64);
  const at = (x, y) => ({ x, y, constrain(o) { o.x = Math.max(0.2, Math.min(9.8, o.x)); o.y = Math.max(0.2, Math.min(4.8, o.y)); } });
  const source = [at(1.5, 2), at(1.5, 3.6)], pass = [at(4.2, 1.6), at(4.2, 2.5)], target = [at(8.2, 0.5), at(8.2, 4.4)];
  /** A segment on the map, as an upright portal one unit high. */
  const portal = ([a, b]) => [[a.x, a.y, 0], [b.x, b.y, 0], [b.x, b.y, 1], [a.x, a.y, 1]];

  function draw() {
    const s = portal(source), p = portal(pass);
    const planes = separators(s, p);
    clear(ctx, w, h);
    drawGrid(ctx, view, w, h);

    // Everything beyond the second portal that could be seen through both.
    let beyond = planeFromPoints(p[0], p[1], p[2]);
    if (distance(beyond, centroid(s)) > 0) beyond = flipPlane(beyond);
    const region = clipToPlanes([[-1, -1, 0.5], [11, -1, 0.5], [11, 6, 0.5], [-1, 6, 0.5]], [beyond, ...planes]);
    if (region.length > 2) {
      ctx.beginPath();
      region.forEach((q, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, view.sx(q[0]), view.sy(q[1])));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,209,102,0.16)';
      ctx.fill();
    }
    for (const { n, d } of planes) {
      if (Math.abs(n[2]) > 1e-6) continue;                 // the slanted ones don't show from above
      const on = [n[0] * d, n[1] * d], along = [-n[1], n[0]];
      line(ctx, view.sx(on[0] - along[0] * 20), view.sy(on[1] - along[1] * 20), view.sx(on[0] + along[0] * 20), view.sy(on[1] + along[1] * 20), C.player, 1, [5, 4]);
    }

    let left = portal(target);
    for (const plane of planes) { left = left && frontPart(left, plane); }
    const seg = (a, b, color, width) => line(ctx, view.sx(a[0]), view.sy(a[1]), view.sx(b[0]), view.sy(b[1]), color, width);
    seg([source[0].x, source[0].y], [source[1].x, source[1].y], C.ray, 4);
    seg([pass[0].x, pass[0].y], [pass[1].x, pass[1].y], C.xSide, 4);
    seg([target[0].x, target[0].y], [target[1].x, target[1].y], C.wallEdge, 4);
    let part = 0;
    if (left) {
      const flat = left.filter((q) => q[2] < 0.01), ends = flat.length > 1 ? flat : left;
      const byAlong = [...ends].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      const a = byAlong[0], b = byAlong[byAlong.length - 1];
      seg(a, b, C.plane, 5);
      part = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(target[1].x - target[0].x, target[1].y - target[0].y);
    }
    label(ctx, 'source', view.sx(source[0].x) - 8, view.sy(source[0].y) - 12, C.ray, 'center');
    label(ctx, 'last', view.sx(pass[0].x), view.sy(pass[0].y) - 12, C.xSide, 'center');
    label(ctx, 'target', view.sx(target[0].x) + 10, view.sy(target[0].y), C.dim);
    for (const e of [...source, ...pass, ...target]) disc(ctx, view.sx(e.x), view.sy(e.y), 5, C.hit);
    readout.textContent = left
      ? `${(100 * part).toFixed(0)}% of the target can be seen through both portals: carry on through that part of it`
      : 'nothing of the target can be seen from anywhere in the source: this chain ends here';
  }
  enableDrag(canvas, view, [...source, ...pass, ...target], draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: the level

(function pvsDemo() {
  const eye = add(PLAYER_START.pos, [0, 0, EYE_HEIGHT]);
  let t = performance.now();
  const level = compileSealed(LEVEL_BRUSHES, eye);
  const compileMs = performance.now() - t;
  t = performance.now();
  computePVS(level);
  const visMs = performance.now() - t;
  bakeLevel(level, LEVEL_LIGHTS);
  const hull = buildHull(LEVEL_BRUSHES, PLAYER_MIN, PLAYER_MAX);

  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const mm = setupCanvas(document.getElementById('g-map')), mmView = makeView(10.4, 4, 26);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-pvs', 'g-freeze', 'g-mouse']);
  const readout = document.getElementById('g-readout');
  const player = createPlayer([...PLAYER_START.pos], PLAYER_START.yaw);
  const cam = createCamera(eye, PLAYER_START.yaw, 0);
  mouseLook(canvas, cam, () => ui['g-mouse']);
  document.getElementById('g-mouse').addEventListener('change', () => document.exitPointerLock());
  let frozen = null, leaf = leafAt(level.root, eye);

  animate((dt) => {
    if (ui['g-freeze']) {
      frozen ??= { leaf, pos: [...cam.pos], yaw: cam.yaw };
      flyCamera(cam, keys, dt);
    } else {
      if (frozen) { cam.yaw = frozen.yaw; frozen = null; }
      lookKeys(cam, keys, dt);
      player.yaw = cam.yaw;
      movePlayer(hull, player, keys, dt);
      playerCamera(player, cam);
      leaf = leafAt(level.root, cam.pos);
    }
    const t1 = performance.now();
    const faces = renderWorld(screen, cam, level, { noPVS: !ui['g-pvs'], eyeLeaf: leaf });
    const ms = performance.now() - t1;
    screen.present();

    clear(mm.ctx, mm.w, mm.h);
    const mark = level.mark;
    drawLevelMap(mm.ctx, mmView, level, frozen ? 10 : cam.pos[2], (f) => f.mark === mark ? '#5a5030' : null);
    if (frozen) disc(mm.ctx, mmView.sx(frozen.pos[0]), mmView.sy(frozen.pos[1]), 5, C.plane);
    drawEye(mm.ctx, mmView, cam);

    const sees = leaf.solid ? 0 : leaf.pvs.reduce((a, b) => a + b, 0);
    const marked = level.faces.filter((f) => f.mark === mark).length;
    readout.textContent =
      `compiled in ${compileMs.toFixed(0)} ms (${level.outside} faces outside the level removed), visibility in ${visMs.toFixed(0)} ms\n` +
      `${level.leaves.length} leaves, ${level.portals.length} portals; ${frozen ? 'frozen in' : 'you are in'} leaf ${leaf.id}, which can see ${sees} leaves\n` +
      `${marked} of ${level.faces.length} faces could be visible, ${faces.length} are in view and facing us\n` +
      `${(screen.stats.tested / screen.pixels.length).toFixed(2)} × the screen covered, ${ms.toFixed(2)} ms`;
  });
})();
