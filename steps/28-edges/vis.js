'use strict';
/*
 * What can be seen from where, worked out before the game starts.
 *
 * Leaves are joined by portals: the openings between them. Two leaves can see
 * each other only through a chain of portals, so following the chains tells
 * us, for every leaf, which others could ever be visible from anywhere inside
 * it: its potentially visible set, one bit per leaf.
 */

/**
 * Finds all portals. Every opening between two leaves lies in the plane of
 * some node. So for each node take a huge square in its plane, cut it down to
 * the node's piece of space, and sort the result into the leaves on either
 * side. What touches air on both sides is a portal.
 */
function findPortals(root) {
  const portals = [];
  (function visit(node, around) {
    if (node.leaf) return;
    const whole = clipToPlanes(hugePolygon(node.plane), around);
    if (whole.length >= 3) {
      for (const a of sortIntoLeaves(node.front, whole)) {
        for (const b of sortIntoLeaves(node.back, a.points)) {
          portals.push({ points: b.points, plane: node.plane, front: a.leaf, back: b.leaf });
        }
      }
    }
    visit(node.front, [...around, node.plane]);
    visit(node.back, [...around, flipPlane(node.plane)]);
  })(root, []);
  return portals;
}

/** Pushes a polygon down the tree: the pieces of it that end up in air, with the leaf each is in. */
function sortIntoLeaves(node, points, out = []) {
  if (node.leaf) {
    if (!node.solid) out.push({ leaf: node, points });
    return out;
  }
  const s = splitPolygon(points, node.plane);
  if (s.front || s.on) sortIntoLeaves(node.front, s.front ?? points, out);
  if (s.back) sortIntoLeaves(node.back, s.back, out);
  return out;
}

/**
 * Compiles a level properly: once to find out which leaves can be reached
 * from `start`, and again with only the faces those leaves can see. The faces
 * on the outside of the rock disappear.
 */
function compileSealed(brushes, start) {
  const draft = compileLevel(brushes);
  const next = new Map(draft.leaves.map((l) => [l, []]));
  for (const { front, back } of findPortals(draft.root)) { next.get(front).push(back); next.get(back).push(front); }

  // Flood fill, step 13's, through portals instead of doors.
  const reached = new Set([leafAt(draft.root, start)]);
  for (const leaf of reached) for (const l of next.get(leaf)) reached.add(l);     // the Set grows as we go
  if (reached.has(leafAt(draft.root, [-HUGE / 2, 0, 0]))) throw new Error('the level leaks: there is a way out into the void');

  const inside = draft.faces.filter((f) => frontLeaves(draft.root, f).some((l) => reached.has(l)));
  const level = levelFromTree(brushes, buildNode(inside));
  level.outside = draft.faces.length - inside.length;
  level.portals = findPortals(level.root);
  for (const leaf of level.leaves) leaf.faces = [];
  for (const face of level.faces) for (const leaf of frontLeaves(level.root, face)) leaf.faces.push(face);
  return level;
}

/** The leaves a face can be seen from close up: the ones it borders. */
function frontLeaves(root, face) {
  const above = face.points.map((p) => addScaled(p, face.plane.n, 4 * EPSILON));
  return sortIntoLeaves(root, above).map((s) => s.leaf);
}

// ------------------------------------------------------------- the potentially visible set

/**
 * The planes that separate two portals. Take an edge of `a` and a corner of
 * `b`: if the plane through them has all of `a` behind it and all of `b` in
 * front, then so is everything you can see through both. Any line that goes
 * through `a` and then `b` stays in front of it from there on.
 */
function separators(a, b) {
  const planes = [];
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (const corner of b) {
      const n = cross(sub(q, p), sub(corner, p));
      const len = magnitude(n);
      if (len < 1e-7) continue;
      let plane = makePlane(scale(n, 1 / len), dot(n, p) / len);
      const side = sideOf(plane, a);
      if (side === 0) continue;                       // a is on both sides (or in the plane)
      if (side > 0) plane = flipPlane(plane);
      if (sideOf(plane, b) > 0) planes.push(plane);
    }
  }
  return planes;
}

/** +1 if all points are in front of (or on) the plane, −1 if all behind (or on) it, 0 if mixed or all on it. */
function sideOf(plane, points) {
  let ahead = false, behind = false;
  for (const p of points) {
    const d = distance(plane, p);
    if (d > EPSILON) ahead = true;
    else if (d < -EPSILON) behind = true;
  }
  return ahead === behind ? 0 : ahead ? 1 : -1;
}

/** The part of a polygon in front of a plane, or null. */
function frontPart(points, plane) {
  const s = splitPolygon(points, plane);
  return s.front;
}

/**
 * Fills in leaf.pvs for every leaf: a Uint8Array with 1 for each leaf that
 * might be visible from it.
 *
 * Each portal is looked through in one direction at a time. The first pass is
 * quick and generous: flood through portals that are at least partly in front
 * of the starting one. The second follows every chain of portals and trims
 * the view through each with separating planes, and uses the first pass to
 * give up early.
 */
function computePVS(level) {
  const { leaves, portals } = level, count = leaves.length;
  for (const l of leaves) l.doors = [];
  const doors = [];
  for (const { points, plane, front, back } of portals) {
    // A one-way door: from → to, with its plane facing `to`.
    front.doors.push({ points, plane: flipPlane(plane), from: front, to: back });
    back.doors.push({ points, plane, from: back, to: front });
  }
  for (const l of leaves) doors.push(...l.doors);

  // Pass 1.
  for (const door of doors) {
    const might = door.might = new Uint8Array(count);
    const list = [door.to];
    might[door.to.id] = 1;
    for (const leaf of list) {
      for (const d of leaf.doors) {
        if (might[d.to.id]) continue;
        if (!frontPart(d.points, door.plane) || !frontPart(door.points, flipPlane(d.plane))) continue;
        might[d.to.id] = 1;
        list.push(d.to);
      }
    }
    door.size = list.length;
  }

  // Pass 2, starting with the doors that see least: their exact answers make the later ones faster.
  for (const door of [...doors].sort((a, b) => a.size - b.size)) {
    const sees = new Uint8Array(count);
    sees[door.to.id] = 1;
    const onPath = new Set();
    /**
     * We're in `leaf`, having looked through `source` (what's left of the
     * starting door) and then `last` (what's left of the latest one; null
     * for the first leaf). `might`: the leaves worth looking for.
     */
    const flow = (leaf, source, last, might) => {
      onPath.add(leaf);
      for (const d of leaf.doors) {
        if (onPath.has(d.to) || !might[d.to.id]) continue;
        // Is anything still possible beyond d that we haven't already seen?
        const further = d.sees ?? d.might, both = new Uint8Array(count);
        let news = !sees[d.to.id];
        for (let i = 0; i < count; i++) if (might[i] && further[i]) { both[i] = 1; if (!sees[i]) news = true; }
        if (!news) continue;

        let target = frontPart(d.points, door.plane);
        let from = target && frontPart(source, flipPlane(d.plane));
        if (from && last) {
          for (const plane of separators(from, last)) { target = frontPart(target, plane); if (!target) break; }
          if (target) for (const plane of separators(target, last)) { from = frontPart(from, plane); if (!from) break; }
        }
        if (!target || !from) continue;
        sees[d.to.id] = 1;
        flow(d.to, from, target, both);
      }
      onPath.delete(leaf);
    };
    flow(door.to, door.points, null, door.might);
    door.sees = sees;
  }

  for (const leaf of leaves) {
    leaf.pvs = new Uint8Array(count);
    leaf.pvs[leaf.id] = 1;
    for (const d of leaf.doors) for (let i = 0; i < count; i++) leaf.pvs[i] |= d.sees[i];
  }
}
