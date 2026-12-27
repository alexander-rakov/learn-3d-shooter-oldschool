'use strict';
// Step 24 demos: four brushes going through the compiler, then a whole level to fly through.

// ------------------------------------------------------------ demo 1: the compiler, stage by stage

(function compilerDemo() {
  const { canvas, ctx, w, h } = setupCanvas(document.getElementById('b-canvas'));
  const ui = controls(['b-stage', 'b-node']);
  const readout = document.getElementById('b-readout');
  const BRUSHES = [
    box([0, 0, -0.5], [6, 5, 0], 'stone'),                  // floor
    box([0, 0, -0.5], [6, 0.6, 2], 'brick'),                // wall, standing in the floor
    box([3.8, 1.8, -0.25], [5, 3, 0.9], 'metal'),           // crate, sunk into it
    ramp([0.8, 2, 0], [3, 3.6, 1.1], '+x', 'sand'),         // ramp, standing on it
  ];
  const COLORS = [[110, 122, 150], [239, 71, 111], [255, 209, 102], [6, 214, 160]];
  const cam = orbitCamera(canvas, w, h, [3, 2.6, 0.5], 11.5, -1.95, -0.55, () => draw());

  const raw = BRUSHES.map(brushPolygons);
  const surface = visibleSurface(BRUSHES);
  const { root, faces, leaves } = compileLevel(BRUSHES);
  // Every node, with the planes above it (facing the side the node is on) and the faces on either side.
  const nodes = [];
  const under = (n) => n.leaf ? [] : [...n.faces, ...under(n.front), ...under(n.back)];
  (function visit(n, around) {
    if (n.leaf) return;
    nodes.push({ node: n, around, depth: around.length, front: new Set(under(n.front)), back: new Set(under(n.back)) });
    visit(n.front, [...around, n.plane]);
    visit(n.back, [...around, flipPlane(n.plane)]);
  })(root, []);
  document.getElementById('b-node').max = nodes.length;

  const nearest = (list) => list.map((f) => [f, magnitude(sub(centroid(f.points), cam.pos))]).sort((a, b) => b[1] - a[1]).map((k) => k[0]);
  const shade = (c, n, a = 1) => `rgba(${c.map((v) => Math.round(v * (0.72 + 0.25 * n[2] - 0.12 * n[1])))},${a})`;
  const seen = (list) => nearest(list.filter((f) => distance(f.plane, cam.pos) > 0));
  const owner = (f) => COLORS[raw.findIndex((polys) => polys.some((q) => q.plane === f.plane))];

  function draw() {
    clear(ctx, w, h);
    const stage = ui['b-stage'];
    document.getElementById('b-node').disabled = stage !== 'bsp';
    if (stage === 'brushes') {
      for (const [i, polys] of raw.entries()) for (const f of polys) polygon3(ctx, cam, f.points, shade(COLORS[i], f.plane.n, 0.12), `rgb(${COLORS[i]})`, 1.2);
      readout.textContent = `${BRUSHES.length} brushes: ${BRUSHES.map((b) => b.planes.length).join(' + ')} planes\nthey may overlap: the wall and the crate reach down into the floor`;
    } else if (stage === 'faces') {
      for (const f of seen(raw.flat())) polygon3(ctx, cam, f.points, shade(owner(f), f.plane.n), 'rgba(0,0,0,0.6)');
      readout.textContent = `${raw.flat().length} polygons, one per plane\nsome are partly inside another brush, where nobody can see them`;
    } else if (stage === 'csg') {
      for (const f of seen(surface)) polygon3(ctx, cam, f.points, shade(owner(f), f.plane.n), '#fff');
      for (const f of raw.flat()) polygon3(ctx, cam, f.points, null, 'rgba(255,93,93,0.35)');
      readout.textContent = `${surface.length} polygons after cutting away everything inside another brush\nthe floor now has holes where the wall, the crate and the ramp stand`;
    } else {
      const k = Math.min(nodes.length, ui['b-node']) - 1, { node, around, depth, front, back } = nodes[k];
      const here = new Set(node.faces);
      for (const f of seen(faces)) {
        const c = here.has(f) ? [255, 255, 255] : front.has(f) ? [6, 180, 135] : back.has(f) ? [235, 130, 30] : [52, 58, 72];
        polygon3(ctx, cam, f.points, shade(c, f.plane.n), 'rgba(0,0,0,0.6)');
      }
      // The node's plane, cut down to the piece of space this node is about.
      const limits = boxPlanes([-0.8, -0.8, -1.2], [6.8, 5.8, 2.6], 'stone').map(flipPlane);
      const sheet = clipToPlanes(hugePolygon(node.plane), [...limits, ...around]);
      if (sheet.length > 2) polygon3(ctx, cam, sheet, 'rgba(76,201,240,0.28)', C.ray, 1.5);
      const kind = (n) => n.leaf ? (n.solid ? 'a leaf: rock' : 'a leaf: air') : 'cut further';
      readout.textContent =
        `node ${k + 1} of ${nodes.length}, depth ${depth}. Plane: n = (${node.plane.n.map((v) => v.toFixed(2)).join(', ')}), d = ${node.plane.d.toFixed(2)}\n` +
        `in front (green): ${front.size} faces, ${kind(node.front)}   behind (orange): ${back.size} faces, ${kind(node.back)}\n` +
        `the finished tree has ${leaves.length} leaves of air; ${faces.length} faces, ${faces.length - surface.length} more than before because of splits`;
    }
  }
  for (const id of ['b-stage', 'b-node']) document.getElementById(id).addEventListener('input', draw);
  draw();
})();

// ------------------------------------------------------------ demo 2: the level

(function levelDemo() {
  const t0 = performance.now();
  const level = compileLevel(LEVEL_BRUSHES);
  const compileMs = performance.now() - t0;
  const canvas = document.getElementById('g-view');
  const screen = createScreen(canvas);
  const mm = setupCanvas(document.getElementById('g-map')), mmView = makeView(10.4, 4, 26);
  const keys = keyboard(document.getElementById('g-game'));
  const ui = controls(['g-order', 'g-test', 'g-limit']);
  const readout = document.getElementById('g-readout');
  const cam = createCamera([4.5, 6.6, 1], -0.9, 0.1);
  mouseLook(canvas, cam);

  animate((dt) => {
    flyCamera(cam, keys, dt);
    const t1 = performance.now();
    const total = level.lastCount ?? 100;
    const faces = renderWorld(screen, cam, level, {
      backToFront: ui['g-order'] === 'far', depthTest: ui['g-test'],
      limit: ui['g-limit'] >= 100 ? Infinity : Math.ceil(total * ui['g-limit'] / 100),
    });
    level.lastCount = faces.length;
    const ms = performance.now() - t1;
    screen.present();

    clear(mm.ctx, mm.w, mm.h);
    drawLevelMap(mm.ctx, mmView, level, cam.pos[2]);
    drawEye(mm.ctx, mmView, cam);

    const leaf = leafAt(level.root, cam.pos), area = screen.w * screen.h;
    readout.textContent =
      `${LEVEL_BRUSHES.length} brushes → ${level.faces.length} faces, ${level.nodes} nodes, ${level.leaves.length} leaves of air, in ${compileMs.toFixed(0)} ms\n` +
      `eye at (${cam.pos.map((v) => v.toFixed(1)).join(', ')}): ${leaf.solid ? 'inside the rock' : `leaf ${leaf.id}`}\n` +
      `${faces.length} faces, ${(screen.stats.tested / area).toFixed(2)} × the screen covered, ${(screen.stats.pixels / area).toFixed(2)} × drawn, ${ms.toFixed(2)} ms`;
  });
})();
