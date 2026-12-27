'use strict';
/*
 * Something to look for: five spinning gems. They aren't part of the BSP
 * tree. They are ordinary faces, made afresh every frame, drawn after the
 * level and tested against the z-buffer it left behind. Quake draws its
 * monsters, weapons and items that way.
 */

const GEM_PLACES = [
  [16.5, 14.8, -1.05],   // the vault
  [5.5, 16.1, -0.45],    // on the altar in the crypt
  [18.2, 11, 2.45],      // the upper room, past the pyramid
  [5, 4, 2.45],          // the middle of the bridge
  [15.5, 9.5, 0.15],     // on top of the crates
];

function createGems() { return GEM_PLACES.map((pos) => ({ pos, taken: false })); }

const GEM_COLOR = nearestColor(PALETTE, 255, 190, 60);

/** An octahedron: a square turned to `angle`, and a point above and below. Eight triangles. */
function gemFaces(pos, angle, size = 0.16) {
  const ring = [0, 1, 2, 3].map((i) => {
    const a = angle + i * Math.PI / 2;
    return add(pos, [Math.cos(a) * size, Math.sin(a) * size, 0]);
  });
  const top = add(pos, [0, 0, size * 1.5]), bottom = add(pos, [0, 0, -size * 1.5]);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    for (const points of [[top, a, b], [bottom, b, a]]) {
      const plane = planeFromPoints(...points);
      const face = makeFace(points, plane, 'stone');
      // A surface of one texel: a solid colour, darker the more it faces down or away.
      const dark = Math.round(20 - 14 * plane.n[2] + 10 * plane.n[0]);
      face.surface = { w: 1, h: 1, texels: [COLORMAP[Math.max(0, dark) * 256 + GEM_COLOR]] };
      faces.push(face);
    }
  }
  return faces;
}

/** Draws the gems that are left, bobbing and turning. Call it after the level. */
function drawGems(screen, cam, gems, time) {
  const frustum = frustumPlanes(cam);
  for (const gem of gems) {
    if (gem.taken) continue;
    const pos = add(gem.pos, [0, 0, 0.05 * Math.sin(time * 3)]);
    for (const face of gemFaces(pos, time * 2)) drawFace(screen, cam, face, frustum);
  }
}

/** Takes every gem the player's box touches. Returns how many are left. */
function takeGems(gems, p) {
  for (const gem of gems) {
    const [x, y, z] = sub(gem.pos, p.pos);
    if (Math.abs(x) < 0.45 && Math.abs(y) < 0.45 && z > -0.3 && z < PLAYER_MAX[2] + 0.2) gem.taken = true;
  }
  return gems.filter((g) => !g.taken).length;
}
