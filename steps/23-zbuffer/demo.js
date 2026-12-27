'use strict';
// Step 23 demo: shapes that pass through each other, drawn with and without a z-buffer.

/** Turns points around a vertical axis through (cx, cy) by angle a, and leans them over by angle b. */
function spin(points, [cx, cy, cz], a, b) {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return points.map(([x, y, z]) => {
    const dx = x - cx, dy = y - cy, dz = z - cz;
    const x1 = dx * ca - dy * sa, y1 = dx * sa + dy * ca;       // step 2's rotation, on the map
    return [cx + x1 * cb - dz * sb, cy + y1, cz + x1 * sb + dz * cb];   // and again, in the x–z plane
  });
}

const faceOf = (points, tex) => makeFace(points, planeFromPoints(points[0], points[1], points[2]), tex);

const ROOM = boxPolygons([0, 0, 0], [8, 7, 3.5], true).map((p, i) => faceOf(p, ['stone', 'stone', 'stone', 'stone', 'ceil', 'floor'][i]));
const STILL = [
  ...boxPolygons([1, 5, 0], [2.2, 6.2, 0.8]).map((p) => faceOf(p, 'metal')),
  ...boxPolygons([1.6, 4.4, 0], [2.6, 5.6, 1.4]).map((p) => faceOf(p, 'brick')),       // overlaps the first
  ...pyramidPolygons(6.7, 1.5, 1, 0, 2).map((p) => faceOf(p, 'sand')),
];

/** Three beams, each lying over the next in a circle: no order of drawing them is right. */
const CYCLE = (() => {
  const beams = [], c = [4.6, 4.5, 1.2];
  for (let i = 0; i < 3; i++) {
    const beam = boxPolygons([c[0] - 1.1, c[1] - 0.62, c[2] - 0.1], [c[0] + 1.1, c[1] - 0.38, c[2] + 0.1]);
    const a = i * 2 * Math.PI / 3;
    for (const p of beam) {
      // Lean each beam so that it starts below one neighbour and ends above the other.
      const leaned = p.map(([x, y, z]) => [x, y, z + (x - c[0]) * 0.35]);
      beams.push(faceOf(spin(leaned, c, a, 0), 'blue'));
    }
  }
  return beams;
})();

(function zDemo() {
  const canvas = document.getElementById('z-view');
  const screen = createScreen(canvas);
  const depthCanvas = document.getElementById('z-depth');
  const depthScreen = createScreen(depthCanvas);
  const keys = keyboard(document.getElementById('z-game'));
  const ui = controls(['z-mode', 'z-order', 'z-spin']);
  const readout = document.getElementById('z-readout');
  const cam = createCamera([0.8, 2.9, 1.8], 0.12, -0.12);
  mouseLook(canvas, cam);
  let angle = 0.4, hover = null;
  canvas.addEventListener('pointermove', (e) => { const p = canvasPoint(canvas, e); hover = { x: Math.floor(p.x), y: Math.floor(p.y) }; });
  canvas.addEventListener('pointerleave', () => { hover = null; });

  animate((dt) => {
    flyCamera(cam, keys, dt);
    cam.pos = cam.pos.map((v, i) => Math.max(0.1, Math.min([7.9, 6.9, 3.4][i], v)));
    if (ui['z-spin']) angle += dt * 0.7;
    const centre = [3.8, 2.2, 1.4];
    const turning = [
      ...boxPolygons([3.0, 1.9, 1.1], [4.6, 2.5, 1.7]).map((p) => faceOf(spin(p, centre, angle, 0.5), 'paving')),
      ...boxPolygons([3.5, 1.2, 1.0], [4.1, 3.2, 1.8]).map((p) => faceOf(spin(p, centre, -angle * 0.6, -0.3), 'brick')),
    ];

    const faces = [...ROOM, ...STILL, ...CYCLE, ...turning];
    const far = new Map(faces.map((f) => [f, magnitude(sub(scale(f.points.reduce(add), 1 / f.points.length), cam.pos))]));
    if (ui['z-order'] === 'far') faces.sort((a, b) => far.get(b) - far.get(a));
    if (ui['z-order'] === 'near') faces.sort((a, b) => far.get(a) - far.get(b));

    screen.clear();
    const frustum = frustumPlanes(cam), depthTest = ui['z-mode'];
    for (const f of faces) drawFace(screen, cam, f, frustum, depthTest);
    screen.present();

    // The z-buffer as a picture: near is bright.
    for (let i = 0; i < screen.zbuffer.length; i++) {
      const k = Math.min(255, Math.round(255 * Math.min(1, screen.zbuffer[i] * 0.9) ** 0.6));
      depthScreen.pixels[i] = rgb(k, k, k);
    }
    depthScreen.present();

    const { tested, pixels } = screen.stats, area = screen.w * screen.h;
    let text = `${faces.length} polygons, ${tested} pixels covered (${(tested / area).toFixed(2)} × the screen), ` +
      `${pixels} drawn (${(pixels / area).toFixed(2)} ×)`;
    if (hover && hover.x >= 0 && hover.x < screen.w && hover.y >= 0 && hover.y < screen.h) {
      const z = screen.zbuffer[hover.y * screen.w + hover.x];
      text += `\npixel (${hover.x}, ${hover.y}): 1/v = ${z.toFixed(3)}, so v = ${(1 / z).toFixed(2)} units away`;
    } else text += '\nhover the left picture to read the z-buffer';
    readout.textContent = text;
  });
})();
