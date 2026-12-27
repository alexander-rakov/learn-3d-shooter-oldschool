# Plan

A step-by-step, interactive series that rebuilds a Wolfenstein-3D-style raycaster in
plain JavaScript, then looks at how Doom's and Quake's engines differed. Each step is one page
(`steps/NN-name/index.html`) with the explanation, interactive demos, and a
complete runnable copy of the code at that point.

Each step also has a "How it was done in 1992" box comparing our code with the
original games.

## Conventions

- Plain JS + `<canvas>`, no libraries, no build step. Classic `<script>` tags (not
  ES modules) so pages work when opened from `file://`.
- The 3D view is a 320×200 software framebuffer (`ImageData` + `Uint32Array`),
  scaled up with `image-rendering: pixelated`.
- World: x right, **y down**, 1 unit = 1 map cell. Positive angles turn clockwise.
- Camera = `pos`, unit direction `d`, plane `p = perp(d) · tan(FOV/2)`; ray for
  column x is `d + c·p` with `c = 2x/W − 1`.
- `common/` holds only scaffolding (styles, drawing, input). Engine code lives in
  each step's `raycaster.js` (from step 5), copied forward and extended, so
  `diff steps/08-*/raycaster.js steps/09-*/raycaster.js` shows exactly what a step adds.

## Part 1: The maths ✅

| # | Step | Key ideas | 1992 box |
|---|------|-----------|----------|
| 1 | Vectors and coordinates | points vs vectors, dot product, projection, perp | 16.16 fixed point, FixedMul |
| 2 | Angles and rotation | (cos θ, sin θ), atan2, rotation matrix | sine tables, Doom's binary angles |
| 3 | The camera | dir + plane, rays per column, camera matrix M = [p d] and M⁻¹ | `pixelangle[]`, shrinkable view |
| 4 | Ray marching | grid map, naive marching, accuracy vs. cost | cycle budget of a 386 |
| 5 | DDA | deltaDist/sideDist, exact grid traversal | `AsmRefresh`, Amanatides & Woo |

## Part 2: From 2D to "3D" ✅

| # | Step | Key ideas | 1992 box |
|---|------|-----------|----------|
| 6 | Perspective projection | similar triangles, `projScale / z`, flat-shaded frame | VGA mode 13h / Mode X, compiled scalers |
| 7 | The fisheye problem | distance vs. depth, `t` is already depth, angle- vs plane-spaced rays | `CalcHeight` |
| 8 | Movement and collision | dt, strafing, box collision, sliding | 70 Hz tics, `ClipMove` |
| 9 | Textured walls | procedural embossed bricks, u from wallX (+ flip), v by stepping | VSWAP, light/dark texture pairs, palette flashes |
| 10 | Floor and ceiling | rowDist, camera matrix forwards, per-row stepping | Wolf3D flat colours, Doom's spans |

## Part 3: Making it a game ✅

| # | Step | Key ideas | 1992 box |
|---|------|-----------|----------|
| 11 | Sprites | billboards, camera space with `M⁻¹`, one-row depth buffer, painter's algorithm, transparent texels, 8 rotation frames, procedural sprites built from shaded parts | posts, `spotvis`, `wallheight[]`, `CalcRotate` |
| 12 | Doors and push-walls | a thin wall across the middle of a cell (`crossInCell`), sliding panel and gap, door frames, door state machine, push-walls | door tiles, half-steps in `AsmRefresh`, `OPENTICS`, `pwallpos` |
| 13 | Shooting and enemies | hitscan with a texel test, line of sight as `castRay(b − a)`, hearing as a flood fill through open doors, tile-to-tile chasing, the state machine as a table, a fixed random table | `statetype`, `US_RndT`, `GunAttack` / `T_Shoot`, areas and `madenoise`, `SelectChaseDir` |
| 14 | HUD, weapon and pickups | `subScreen`, a 5×7 bitmap font, status bar, weapon bob, flashes, pickups table, gold key and locked doors, exit and end-of-floor ratios; extras: Web Audio sound effects, automap from seen cells, mouse look, light falloff | the status bar face, palette flashes, `GetBonus`, kill/secret/treasure ratios, AdLib and Sound Blaster |

New files: `sprites.js` (from step 11), `game.js` (from step 13: robots, shooting,
pickups, kept apart from the engine in `raycaster.js`), `hud.js` and `audio.js` (step 14).

## Part 4: How Doom did it differently ✅

| # | Step | Key ideas | 1993 box |
|---|------|-----------|----------|
| 15 | From grids to polygons | vertices, linedefs, sidedefs, sectors built from sector outlines, front = right of v1 → v2, `sectorAt`, the 2D cross product, ray vs. every linedef, textures along a line, circle vs. segment collision | WAD lumps, `BLOCKMAP` |
| 16 | Projecting wall segments | endpoints into camera space (`M⁻¹`), back-face culling, near-plane clipping, 1/z and along/z linear in screen x (perspective-correct vs. affine), one-row depth buffer | `R_AddLine` angles, `rw_scalestep`, why Doom never divides per pixel |
| 17 | Variable heights | per-sector floor/ceiling, segs, upper/lower walls, clip arrays (`top`/`bottom`), floors per column, portal rendering (needs convex sectors), step height and headroom | `ceilingclip`/`floorclip`, pegging, the Build engine's portals |
| 18 | BSP trees | partitions, node builder (choose, split with texture offsets, convex subsectors), front-to-back walk, solid segs, bounding boxes, `subsectorAt` | `NODES`/`SSECTORS`/`SEGS`, `R_RenderBSPNode`, why the map can't move sideways |
| 19 | Visplanes and lighting | visplanes (`findPlane`, `checkPlane`), columns to spans (`makeSpans`), spans as step 10 rows, median-cut palette, COLORMAP, Doom's light formula, fake contrast, the sky | `MAXVISPLANES`, `COLORMAP`/`PLAYPAL`, light specials |

Part 4 has its own engine: `level.js` (the map), `renderer.js` (copied forward like
`raycaster.js`), `bsp.js` (step 18) and `colormap.js` (step 19). Textures are shared in
spirit with Part 2 (`textures.js`), plus flats and a sky. Each step's 1993 box is titled
“How Doom did it in 1993” (`aside.retro.doom`).

The Ken Silverman / Build aside went into step 17, next to our own portal renderer, rather
than step 19.

## Part 5: True 3D, like Quake ✅

| # | Step | Key ideas | 1996 box |
|---|------|-----------|----------|
| 20 | A camera that looks up | yaw/pitch, `right`/`up`/`fwd`, inverse = transpose, `x = W/2 + f·u/v`, `y = H/2 − f·w/v`, wireframe | `vpn`/`vright`/`vup`, floating point |
| 21 | Planes and clipping | signed distance `n·p − d`, 3D cross product, Sutherland–Hodgman, the frustum as 5 world-space planes | `R_ClipEdge`, cached edges |
| 22 | Filling and texturing polygons | pixel centres, spans from clockwise edges, texture axes from the normal, gradients of 1/v, s/v, t/v from the plane equation, affine vs. every N vs. every pixel | `D_DrawSpans8`, overlapping the FPU divide |
| 23 | The z-buffer | painter's algorithm and where it fails, 1/v per pixel, overdraw | written by the world, read by the models |
| 24 | Brushes and a 3D BSP | brushes as planes, `carve`, CSG, plane BSP with air/rock leaves, front-to-back walk with bounding boxes | `qbsp`, `.map`, `.bsp` |
| 25 | Moving in 3D | `trace` through the tree, grown brushes (hulls), sliding, creases, step-up, Quake's friction and acceleration | `SV_RecursiveHullCheck`, strafe jumping |
| 26 | Lightmaps | luxels every 16 texels, shadows with `trace`, surface cache, 64-level colormap, per-lamp shares for flicker | `light`, `D_CacheSurface`, light styles |
| 27 | Potentially visible sets | portals, sealing the outside, leaks, separating planes, `flow`, marking nodes | `vis`, `RecursiveLeafFlow` |
| 28 | Edge-sorted spans | edge table, active edges, BSP order as the sort key, z written but not read, z-tested gems, wrap-up | `R_ScanEdges`, GLQuake |

Each step's box is titled “How Quake did it in 1996” (`aside.retro.quake`).

Decisions made along the way:

- **World axes** stay Part 4's (x right, y down on the map), with z up. Polygons are clockwise seen
  from the front, so `cross(b − a, c − a)` points at the viewer. `u` is now in world units, not in
  units of `p`; the field of view lives in `f`.
- **Levels** are JS lists of brushes: `carve` digs rooms out of a block of rock, then `box`, `ramp`,
  `column` and `cutBrush` add to them. No `.map` importer.
- **The z-buffer** is the main renderer from step 23 on; step 28 adds edge sorting next to it, and the
  finale can switch between the two.
- **Collision** got its own step (25), using hulls made by the same compiler.
- **The PVS** uses the real portal-flow algorithm rather than sampling: it takes about 0.1 s for our level.
- **Textures** are stored row by row (Parts 2–4 store columns), and are true colour until step 26.
- **References to earlier steps** link to the exact section, and a short “Remind me” box
  (`aside.recap`) right after the paragraph says what's needed from it there. Abbreviations are spelled out
  on every page that leans on them.
- **Left out:** alias models, particles, water, networking (mentioned in step 28's wrap-up), merging of
  faces, mipmaps.

## Open questions / ideas

- Blog publishing: GitHub Pages straight from this repo will work as-is (no build).
- Part 3 kept the engine (`raycaster.js`) and the game (`game.js`) apart rather than adding
  an "engine API". Part 4 replaced the grid with its own renderer (`renderer.js`).
- Possible Part 4 extras: sprites in the Doom renderer (vissprites clipped by drawsegs),
  moving floors and ceilings (doors, lifts), transparent middle textures.
- Possible extra step between 10 and 11: performance (typed arrays, avoiding
  allocations in the frame loop, measuring frame time), plus a fixed-point
  version of `castRay` as a 1992 experiment.
