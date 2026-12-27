'use strict';
/*
 * The level for the rest of Part 5: rooms carved out of a block of rock, with
 * brushes added inside them. Things to notice, all impossible in Part 4:
 * a bridge you can walk over and under, ramps, a room above another room,
 * and a vaulted ceiling. Compile it with compileLevel(LEVEL_BRUSHES).
 */

const LEVEL_BRUSHES = (() => {
  const HALL  = { wall: 'stone', floor: 'floor', ceil: 'ceil' };
  const CRYPT = { wall: 'brick', floor: 'dark', ceil: 'dark' };
  const VAULT = { wall: 'blue', floor: 'dark', ceil: 'ceil' };
  const UPPER = { wall: 'sand', floor: 'paving', ceil: 'sand' };

  // ---- rock, and the holes in it: [x, y, z] from, to
  let r = rock([-1, -1, -2.5], [22.5, 18, 6], 'stone');
  r = carve(r, [0, 0, 0],          [10, 8, 4],         HALL);
  r = carve(r, [2, 11, -1.5],      [9, 17, 1.25],      CRYPT);
  r = carve(r, [13, 8, -1.5],      [19, 16, 1],        VAULT);
  r = carve(r, [13, 1, 2],         [19, 12, 5],        UPPER);    // partly above the vault
  r = carve(r, [20, 4, -1.5],      [21.5, 14.5, 3.75], UPPER);    // the shaft with the ramp
  r = carve(r, [4, 8, -1.5],       [6, 11, 1.75],      CRYPT);    // hall → crypt
  r = carve(r, [9, 13, -1.5],      [13, 14.5, 0],      CRYPT);    // crypt → vault
  r = carve(r, [19, 13, -1.5],     [20, 14.5, 0],      VAULT);    // vault → shaft
  r = carve(r, [19, 4, 2],         [20, 5.5, 3.5],     UPPER);    // shaft → upper room
  r = carve(r, [10, 3.25, 2],      [13, 4.75, 3.5],    UPPER);    // upper room → hall

  const add = [
    // ---- the hall: two balconies, the bridge between them, a ramp up, a column
    box([0, 0, 1.75], [2, 8, 2], { wall: 'metal', floor: 'metal', ceil: 'metal' }),
    box([8, 2.5, 0], [10, 5.5, 2], { wall: 'brick', floor: 'metal', ceil: 'metal' }),
    box([2, 3.5, 1.75], [8, 4.5, 2], 'metal'),
    ramp([2, 0, 0], [6, 1.5, 2], '-x', { wall: 'brick', floor: 'paving', ceil: 'metal' }),
    column(7.5, 6.5, 0.5, 8, 0, 4, 'sand'),
    column(1, 6.5, 0.25, 8, 0, 1.75, 'sand'),
    column(1, 1, 0.25, 8, 0, 1.75, 'sand'),
    // ---- the crypt: columns and an altar
    column(4, 14, 0.4, 6, -1.5, 1.25, 'stone'),
    column(7, 14, 0.4, 6, -1.5, 1.25, 'stone'),
    box([4.5, 15.75, -1.5], [6.5, 16.5, -0.9], 'paving'),
    // ---- the vault: crates
    box([14, 9, -1.5], [15, 10, -0.9], 'metal'),
    box([15, 9, -1.5], [16, 10, -0.3], 'metal'),
    box([17.5, 14.5, -1.5], [18.5, 15.5, -0.5], 'metal'),
    // ---- the ramp up the shaft, and the landing at its top
    ramp([20, 5.5, -1.5], [21.5, 13, 2], '-y', UPPER),
    box([20, 4, -1.5], [21.5, 5.5, 2], UPPER),
    // ---- the upper room: a stone pyramid, and beams that make the ceiling a vault
    cutBrush(cutBrush(cutBrush(cutBrush(box([15, 8, 2], [17, 10, 3.5], 'dark'),
      [15, 10, 2], [15, 8, 2], [16, 9, 3.5], 'dark'), [17, 8, 2], [17, 10, 2], [16, 9, 3.5], 'dark'),
      [15, 8, 2], [17, 8, 2], [16, 9, 3.5], 'dark'), [17, 10, 2], [15, 10, 2], [16, 9, 3.5], 'dark'),
    cutBrush(box([13, 1, 3.75], [15, 12, 5], 'sand'), [13, 1, 3.75], [15, 12, 5], [15, 1, 5], 'ceil'),
    cutBrush(box([17, 1, 3.75], [19, 12, 5], 'sand'), [17, 1, 5], [19, 12, 3.75], [19, 1, 3.75], 'ceil'),
  ];
  for (let i = 0; i < 5; i++) {        // stairs down to the crypt
    add.push(box([4, 8 + i * 0.5, -1.5], [6, 8.5 + i * 0.5, -0.25 * (i + 1)], { wall: 'stone', floor: 'paving', ceil: 'stone' }));
  }
  return [...rockBrushes(r), ...add];
})();

const PLAYER_START = { pos: [4.5, 6.6, 0], yaw: -0.9 };

// power: brightness right next to the lamp (1 = full bright). radius: where it reaches zero.
const LEVEL_LIGHTS = [
  { pos: [1, 4, 3.6],        power: 0.9, radius: 9 },  // hall, above the west balcony
  { pos: [9.2, 1.2, 3],      power: 0.8, radius: 9 },  // hall, north-east corner
  { pos: [5.5, 7, 3.2],      power: 0.5, radius: 7.5 },  // hall, south side
  { pos: [5, 9.5, 1.3],      power: 0.9, radius: 4.5 },  // stairs to the crypt
  { pos: [5.5, 13, 0.9],     power: 1.0, radius: 7.5 },  // crypt
  { pos: [11, 13.75, -0.3],  power: 0.8, radius: 4 },  // crypt → vault
  { pos: [16, 12.5, 0.6],    power: 1.1, radius: 7.5 },  // vault
  { pos: [20.75, 9, 3.2],    power: 1.0, radius: 7.5 },  // the shaft
  { pos: [16, 3.5, 4.6],     power: 1.1, radius: 9 },  // upper room, north end
  { pos: [14.2, 10.8, 3.4],  power: 0.8, radius: 6 },  // upper room, behind the pyramid
];
