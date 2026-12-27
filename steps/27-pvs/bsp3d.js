'use strict';
/*
 * Step 18's BSP tree with planes instead of lines.
 *
 * A node is { plane, faces, front, back, box }: the plane, the faces lying in
 * it, and the two halves of space. A leaf is { leaf: true, solid }: a convex
 * piece of space that is either all rock or all air.
 */

/** Which of the faces' planes should cut this piece of space? The one that splits few faces and balances the two sides. */
function choosePlane(faces) {
  let best = null, bestScore = Infinity;
  const tried = [];
  // On big levels, trying a sample of the faces is almost as good and much faster.
  const stride = Math.max(1, Math.floor(faces.length / 60));
  for (let k = 0; k < faces.length; k += stride) {
    const { plane } = faces[k];
    if (tried.some((p) => samePlane(p, plane))) continue;
    tried.push(plane);
    let front = 0, back = 0, splits = 0;
    for (const f of faces) {
      let ahead = false, behind = false;
      for (const p of f.points) {
        const d = distance(plane, p);
        if (d > EPSILON) ahead = true;
        else if (d < -EPSILON) behind = true;
      }
      if (ahead) front++;
      if (behind) back++;
      if (ahead && behind) splits++;
    }
    const slanted = Math.max(...plane.n.map(Math.abs)) < 0.999;    // prefer straight cuts
    const score = splits * 8 + Math.abs(front - back) + (slanted ? 20 : 0);
    if (score < bestScore) { bestScore = score; best = plane; }
  }
  return best;
}

/** The same plane, facing either way. */
function samePlane(a, b) {
  const k = dot(a.n, b.n);
  return Math.abs(k) > 1 - 1e-9 && Math.abs(a.d - Math.sign(k) * b.d) < EPSILON;
}

/**
 * Builds the tree for a list of faces. When one side of a plane has no faces
 * left, nothing changes in there any more: it's one leaf. Which kind? The plane
 * was borrowed from a face, and every face has air in front and rock behind.
 */
function buildNode(faces) {
  const plane = choosePlane(faces);
  const here = [], front = [], back = [];
  for (const face of faces) {
    const s = splitPolygon(face.points, plane);
    if (s.on) here.push(face);
    if (s.front) front.push(s.back ? { ...face, points: s.front } : face);
    if (s.back) back.push(s.front ? { ...face, points: s.back } : face);
  }
  return {
    plane, faces: here, box: boundsOf(faces.flatMap((f) => f.points)),
    front: front.length ? buildNode(front) : makeLeaf(false),
    back: back.length ? buildNode(back) : makeLeaf(true),
  };
}

function makeLeaf(solid) { return { leaf: true, solid, id: -1 }; }

/** Calls visit(node or leaf, depth) for the whole tree. */
function eachNode(node, visit, depth = 0) {
  visit(node, depth);
  if (node.leaf) return;
  eachNode(node.front, visit, depth + 1);
  eachNode(node.back, visit, depth + 1);
}

/** Collects a finished tree's faces and air leaves. (Building it may have cut some faces in two.) */
function levelFromTree(brushes, root) {
  const level = { brushes, root, faces: [], leaves: [], nodes: 0 };
  root.parent = null;
  eachNode(root, (node) => {
    if (!node.leaf) node.front.parent = node.back.parent = node;
    if (node.leaf) { if (!node.solid) { node.id = level.leaves.length; level.leaves.push(node); } return; }
    level.nodes++;
    for (const f of node.faces) { f.id = level.faces.length; level.faces.push(f); }
  });
  return level;
}

/** Brushes in, level out. (vis.js has compileSealed, which also throws away the outside.) */
function compileLevel(brushes) {
  return levelFromTree(brushes, buildNode(visibleSurface(brushes)));
}

/** Which leaf is a point in? One signed distance per level of the tree, exactly like subsectorAt. */
function leafAt(root, p) {
  let node = root;
  while (!node.leaf) node = distance(node.plane, p) >= 0 ? node.front : node.back;
  return node;
}
