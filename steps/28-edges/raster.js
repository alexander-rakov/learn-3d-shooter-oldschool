'use strict';
/*
 * Filling polygons: from a convex polygon in the world to textured pixels.
 * New since step 23: spans read from a face's surface (texture and light
 * already combined, see lightmap.js), so there is no wrapping and no lighting
 * left to do per pixel.
 */

// ------------------------------------------------------------- pixels

/** Packs a colour into one 32-bit pixel, as in every step since 6. */
function rgb(r, g, b) {
  return (0xFF000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/** A software framebuffer, with a z-buffer: 1/v of the nearest thing drawn at each pixel so far. */
function createScreen(canvas) {
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  return {
    w: canvas.width, h: canvas.height, ctx, image,
    pixels: new Uint32Array(image.data.buffer),
    zbuffer: new Float32Array(canvas.width * canvas.height),
    stats: { tested: 0, pixels: 0 },
    clear(color = rgb(0, 0, 0)) {
      this.pixels.fill(color);
      this.zbuffer.fill(0);              // 1/v = 0: infinitely far away
      for (const k in this.stats) this.stats[k] = 0;
    },
    present() { this.ctx.putImageData(this.image, 0, 0); },
  };
}

// ------------------------------------------------------------- faces

/**
 * A face: a flat convex polygon with a texture (a name from textures.js). Points go clockwise as seen
 * from the front. `sAxis` and `tAxis` turn a world point into a texel:
 *   s = p · sAxis + s0,   t = p · tAxis + t0
 */
function makeFace(points, plane, tex) {
  const face = { points, plane, tex: TEXTURES[tex], sAxis: null, tAxis: null, s0: 0, t0: 0, lightmap: null, surface: null };
  [face.sAxis, face.tAxis] = textureAxes(plane.n);
  // Shift by whole textures so s and t are never negative on this face.
  // Then dropping the fraction (| 0) always rounds down.
  const minS = Math.min(...points.map((p) => dot(p, face.sAxis)));
  const minT = Math.min(...points.map((p) => dot(p, face.tAxis)));
  face.s0 = -TEX * Math.floor(minS / TEX);
  face.t0 = -TEX * Math.floor(minT / TEX);
  return face;
}

/**
 * Quake's way to put a texture on a face without asking anybody: look at
 * which axis the normal is closest to, and project the texture straight along
 * it. Floors use x and y; walls use z and whichever of x and y runs along
 * them, signed so that s always goes to the viewer's right.
 */
function textureAxes(n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  if (az >= ax && az >= ay) return [[TEX, 0, 0], [0, TEX, 0]];
  if (ax >= ay) return [[0, n[0] > 0 ? -TEX : TEX, 0], [0, 0, -TEX]];
  return [[n[1] > 0 ? TEX : -TEX, 0, 0], [0, 0, -TEX]];
}

/** Is the camera in front of the face? If not, we'd be looking at its back. */
function facesCamera(cam, face) {
  return distance(face.plane, cam.pos) > 0;
}

// ------------------------------------------------------------- gradients

/**
 * 1/v, s/v and t/v are linear across the screen, in x AND y. This works out,
 * for one face, the value of each at the centre of pixel (0, 0) and how much
 * it changes per pixel to the right (…X) and per pixel down (…Y).
 *
 * The ray through a pixel is ray = (x', y', 1) in camera space. A quantity
 * a·ray, for any fixed vector a, is linear in x and y: that's `along`.
 */
function gradients(cam, face) {
  const inCamera = (a) => [dot(a, cam.right), dot(a, cam.up), dot(a, cam.fwd)];
  const along = (a) => ({
    o: (a[0] * (0.5 - cam.w / 2) + a[1] * (cam.h / 2 - 0.5)) / cam.f + a[2],
    x: a[0] / cam.f,
    y: -a[1] / cam.f,
  });
  const { plane } = face;
  // The face's plane, seen from the eye: n · (v · ray) = D, so 1/v = (n/D) · ray.
  const D = -distance(plane, cam.pos);
  const iz = along(scale(inCamera(plane.n), 1 / D));
  // s = sAxis · (v · ray) + (s at the eye), so s/v = sAxis · ray + (s at the eye) · 1/v.
  const s = along(inCamera(face.sAxis)), sEye = dot(face.sAxis, cam.pos) + face.s0;
  const t = along(inCamera(face.tAxis)), tEye = dot(face.tAxis, cam.pos) + face.t0;
  return {
    iz: iz.o,              izX: iz.x,              izY: iz.y,
    sz: s.o + sEye * iz.o, szX: s.x + sEye * iz.x, szY: s.y + sEye * iz.y,
    tz: t.o + tEye * iz.o, tzX: t.x + tEye * iz.x, tzY: t.y + tEye * iz.y,
  };
}

// ------------------------------------------------------------- filling

const MAX_H = 1024;
const spanLeft = new Int32Array(MAX_H), spanRight = new Int32Array(MAX_H);

/**
 * Which pixels does a convex polygon cover? Fills spanLeft and spanRight
 * for every row it touches (the row covers spanLeft ≤ x < spanRight) and
 * returns the rows as [y0, y1). A pixel belongs to the polygon if its CENTRE
 * is inside, so two polygons sharing an edge never both draw a pixel and
 * never leave a gap.
 */
function scanPolygon(pts, w, h) {
  let y0 = h, y1 = 0;
  let a = pts[pts.length - 1];
  for (const b of pts) {
    // Clockwise on screen: edges going down are on the right, edges going up on the left.
    const down = b.y > a.y;
    const side = down ? spanRight : spanLeft;
    const [top, bot] = down ? [a, b] : [b, a];
    const first = Math.max(0, Math.ceil(top.y - 0.5)), last = Math.min(h, Math.ceil(bot.y - 0.5));
    if (first < last) {
      const slope = (bot.x - top.x) / (bot.y - top.y);
      let x = top.x + (first + 0.5 - top.y) * slope;
      for (let y = first; y < last; y++, x += slope) {
        side[y] = Math.max(0, Math.min(w, Math.ceil(x - 0.5)));
      }
      if (first < y0) y0 = first;
      if (last > y1) y1 = last;
    }
    a = b;
  }
  return [y0, y1];
}

function clamp(x, max) { return x < 0 ? 0 : x > max ? max : x; }

const SUBDIVIDE = 16;            // pixels between perspective divisions, like Quake

/**
 * Draws pixels x0 ≤ x < x1 of row y, wherever this face is nearer than what's
 * already there. 1/v is linear along the row, so its exact value at every
 * pixel costs one addition; only the texture coordinates need the division.
 *
 * Rounding can put a texel a hair outside the surface, so the ends of every
 * run are clamped to it. In between, a linear blend can't leave it either.
 */
function drawSpan(screen, g, face, y, x0, x1, depthTest) {
  const { pixels, zbuffer, stats } = screen, { texels, w: sw, h: sh } = face.surface;
  const maxS = sw - 0.01, maxT = sh - 0.01;
  let i = y * screen.w + x0;
  let z = g.iz + g.izX * x0 + g.izY * y;
  let iz = z, sz = g.sz + g.szX * x0 + g.szY * y, tz = g.tz + g.tzX * x0 + g.tzY * y;
  let left = x1 - x0, drawn = 0;
  stats.tested += left;
  let v = 1 / iz, s = clamp(sz * v, maxS), t = clamp(tz * v, maxT);
  while (left > 0) {
    const n = Math.min(SUBDIVIDE, left), ahead = left > SUBDIVIDE ? n : n - 1;
    let ds = 0, dt = 0;
    if (ahead > 0) {
      iz += g.izX * ahead; sz += g.szX * ahead; tz += g.tzX * ahead;
      v = 1 / iz;
      ds = (clamp(sz * v, maxS) - s) / ahead;
      dt = (clamp(tz * v, maxT) - t) / ahead;
    }
    for (let k = 0; k < n; k++, i++) {
      if (!depthTest || z > zbuffer[i]) {
        zbuffer[i] = z;
        pixels[i] = PALETTE[texels[(t | 0) * sw + (s | 0)]];
        drawn++;
      }
      s += ds; t += dt; z += g.izX;
    }
    left -= n;
  }
  stats.pixels += drawn;
}

/** Clip, project, fill. The face's surface is built the first time it's needed. */
function drawFace(screen, cam, face, frustum, depthTest = true) {
  if (!facesCamera(cam, face)) return;
  const points = clipToPlanes(face.points, frustum);
  if (points.length < 3) return;
  if (!face.surface) face.surface = buildSurface(face);
  const g = gradients(cam, face);
  const pts = points.map((p) => project(cam, toCamera(cam, p)));
  const [y0, y1] = scanPolygon(pts, screen.w, screen.h);
  for (let y = y0; y < y1; y++) {
    if (spanLeft[y] < spanRight[y]) drawSpan(screen, g, face, y, spanLeft[y], spanRight[y], depthTest);
  }
}
