'use strict';
/*
 * Lightmaps: how bright every surface is, worked out before the game starts
 * and stored on a coarse grid. Then, at run time, surfaces: a face's texture
 * with its light already mixed in, built once and drawn many times.
 *
 * The grid is one light sample ("luxel") every 16 texels, so 4 × 4 per unit.
 */

const LUXEL = 16;                // texels between light samples
const AMBIENT = 0.1;            // light that gets everywhere

/**
 * Gives a face its grid: enough samples to cover it, aligned to multiples of
 * 16 texels, so neighbouring faces in the same plane sample the same points
 * and their light joins up. Moves the face's texture origin to the grid's
 * corner, so s and t run from 0 to the surface's size.
 */
function makeGrid(face) {
  const s = face.points.map((p) => dot(p, face.sAxis) + face.s0);
  const t = face.points.map((p) => dot(p, face.tAxis) + face.t0);
  const s0 = Math.floor(Math.min(...s) / LUXEL + 1e-6), t0 = Math.floor(Math.min(...t) / LUXEL + 1e-6);
  const s1 = Math.max(s0 + 1, Math.ceil(Math.max(...s) / LUXEL - 1e-6));
  const t1 = Math.max(t0 + 1, Math.ceil(Math.max(...t) / LUXEL - 1e-6));
  face.s0 -= s0 * LUXEL;
  face.t0 -= t0 * LUXEL;
  const w = s1 - s0 + 1, h = t1 - t0 + 1;
  face.lightmap = {
    w, h, light: new Float32Array(w * h), samples: null,
    texS: (s0 * LUXEL) & (TEX - 1), texT: (t0 * LUXEL) & (TEX - 1),     // where the texture starts
  };
}

/**
 * Texel (s, t) back to a point in the world. s and t each fix one coordinate
 * (textures are projected along an axis); the plane's equation gives the third.
 */
function texelToWorld(face, s, t) {
  const { n, d } = face.plane, p = [0, 0, 0];
  const i = face.sAxis.findIndex((k) => k !== 0), j = face.tAxis.findIndex((k) => k !== 0), k = 3 - i - j;
  p[i] = (s - face.s0) / face.sAxis[i];
  p[j] = (t - face.t0) / face.tAxis[j];
  p[k] = (d - n[i] * p[i] - n[j] * p[j]) / n[k];
  return p;
}

/**
 * The points where a face's light is measured: just in front of the surface.
 * The grid is a bit bigger than the face, so a sample can end up inside a
 * neighbouring wall, where it's always dark. Those are pulled towards the
 * middle of the face until they're in the open.
 */
function samplePoints(root, face) {
  const { w, h } = face.lightmap, middle = centroid(face.points), out = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = texelToWorld(face, x * LUXEL, y * LUXEL);
      let q = p;
      for (let pull = 0.05; pull <= 1; pull += 0.1) {
        const above = addScaled(q, face.plane.n, 0.02);
        if (!leafAt(root, above).solid) { q = above; break; }
        q = lerp(p, middle, pull);
      }
      out.push(q);
    }
  }
  return out;
}

/**
 * What one lamp adds to one face: an array of brightness, or null if it can't
 * reach. Quake's formula: fades to zero in a straight line at `radius`, and
 * by the angle at which the light arrives, though never below half.
 */
function lightFace(root, face, lamp) {
  const gap = distance(face.plane, lamp.pos);
  if (gap <= 0 || gap >= lamp.radius) return null;      // behind the face, or too far away
  const { samples } = face.lightmap;
  let out = null;
  for (let i = 0; i < samples.length; i++) {
    const toLamp = sub(lamp.pos, samples[i]), dist = magnitude(toLamp);
    if (dist >= lamp.radius) continue;
    if (trace(root, samples[i], lamp.pos).fraction < 1) continue;        // in shadow
    const cos = dot(toLamp, face.plane.n) / dist;
    out ??= new Float32Array(samples.length);
    out[i] = lamp.power * (1 - dist / lamp.radius) * (0.5 + 0.5 * cos);
  }
  return out;
}

/**
 * Bakes one lamp for the whole level and remembers its share separately, so
 * it can be moved or dimmed without redoing the others. Faces whose light
 * changed lose their surface, and get a new one when they're next drawn.
 */
function bakeLamp(level, lamp) {
  const old = lamp.shares ?? [];
  lamp.shares = level.faces.map((face) => lightFace(level.root, face, lamp));
  level.faces.forEach((face, i) => { if (old[i] || lamp.shares[i]) addUp(level, face); });
}

/** A face's light: the ambient light plus every lamp's share, times how bright that lamp is right now. */
function addUp(level, face) {
  const { light } = face.lightmap;
  light.fill(AMBIENT);
  for (const lamp of level.lamps) {
    const share = lamp.shares?.[face.id];
    if (share) for (let i = 0; i < light.length; i++) light[i] += share[i] * (lamp.dim ?? 1);
  }
  face.surface = null;
}

/** Changes a lamp's brightness, for flickering. Only adding up again, no tracing. */
function dimLamp(level, lamp, k) {
  lamp.dim = k;
  level.faces.forEach((face, i) => { if (lamp.shares[i]) addUp(level, face); });
}

function bakeLevel(level, lamps) {
  level.lamps = lamps.map((l) => ({ ...l }));
  for (const face of level.faces) {
    makeGrid(face);
    face.lightmap.samples = samplePoints(level.root, face);
    face.lightmap.light.fill(AMBIENT);
  }
  for (const lamp of level.lamps) bakeLamp(level, lamp);
}

// ------------------------------------------------------------- surfaces

const surfaceStats = { built: 0 };
let surfaceMode = 'both';        // for the demos: 'both', 'texture' or 'light'

/**
 * Texture × light for a whole face, one 16 × 16 block at a time. A block has
 * a light sample at each corner. Blend down its left and right edges, then
 * across between them, and look every texel up in the colormap.
 */
function buildSurface(face) {
  const { lightmap, tex } = face, { light, texS, texT } = lightmap;
  const w = (lightmap.w - 1) * LUXEL, h = (lightmap.h - 1) * LUXEL;
  const texels = new Uint8Array(w * h);
  for (let by = 0; by < h; by += LUXEL) {
    for (let bx = 0; bx < w; bx += LUXEL) {
      const at = by / LUXEL * lightmap.w + bx / LUXEL;
      const tl = light[at], tr = light[at + 1], bl = light[at + lightmap.w], br = light[at + lightmap.w + 1];
      for (let y = 0; y < LUXEL; y++) {
        const f = y / LUXEL;
        let l = tl + (bl - tl) * f;
        const dl = (tr + (br - tr) * f - l) / LUXEL;
        const row = ((by + y + texT) & (TEX - 1)) << 6;
        let i = (by + y) * w + bx;
        for (let x = 0; x < LUXEL; x++, l += dl) {
          const texel = surfaceMode === 'light' ? WHITE : tex[row | ((bx + x + texS) & (TEX - 1))];
          const dark = surfaceMode === 'texture' || l >= 1 ? 0 : ((1 - l) * (LIGHT_LEVELS - 1)) | 0;
          texels[i++] = COLORMAP[dark * 256 + texel];
        }
      }
    }
  }
  surfaceStats.built++;
  return { w, h, texels };
}

/** Throws all surfaces away (when surfaceMode changes). */
function flushSurfaces(level) { for (const f of level.faces) f.surface = null; }
