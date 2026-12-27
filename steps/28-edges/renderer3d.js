'use strict';
/*
 * Drawing a compiled level: a front-to-back walk of the BSP tree, step 18's
 * renderNode in 3D. New since step 26: only through the parts of the tree
 * that the current leaf's potentially visible set says could matter.
 */

/**
 * Marks everything visible from a leaf: the faces of every leaf in its PVS,
 * and all the nodes on the way up from those leaves to the root. Marks are
 * frame numbers, so old ones don't have to be erased. Only needed when the
 * camera moves to another leaf.
 */
function markVisible(level, leaf) {
  if (level.markedFrom === leaf) return;
  level.markedFrom = leaf;
  const mark = level.mark = (level.mark ?? 0) + 1;
  for (const other of level.leaves) {
    if (leaf && !leaf.pvs[other.id]) continue;           // leaf = null marks everything
    for (const face of other.faces) face.mark = mark;
    for (let n = other; n && n.mark !== mark; n = n.parent) n.mark = mark;
  }
}

/**
 * Is a box completely outside the view? It is if it's entirely behind one of
 * the frustum's planes. Only the corner furthest along the normal matters:
 * if that one is behind, all eight are.
 */
function boxOutside(box, frustum) {
  for (const { n, d } of frustum) {
    const x = n[0] > 0 ? box.max[0] : box.min[0];
    const y = n[1] > 0 ? box.max[1] : box.min[1];
    const z = n[2] > 0 ? box.max[2] : box.min[2];
    if (n[0] * x + n[1] * y + n[2] * z < d) return true;
  }
  return false;
}

/**
 * Collects the faces to draw, nearest first. At each node: everything on our
 * side of the plane, then the faces in the plane that look our way, then
 * everything on the far side.
 */
function walkTree(node, cam, frustum, mark, out) {
  if (node.leaf || node.mark !== mark || boxOutside(node.box, frustum)) return;
  const inFront = distance(node.plane, cam.pos) >= 0;
  walkTree(inFront ? node.front : node.back, cam, frustum, mark, out);
  for (const face of node.faces) if (face.mark === mark && facesCamera(cam, face)) out.push(face);
  walkTree(inFront ? node.back : node.front, cam, frustum, mark, out);
}

/**
 * The faces that might be on screen, nearest first. edges.js needs the same
 * list, so since step 28 this is a function of its own. `eyeLeaf` in opts overrides which leaf's PVS is used; inside rock there is none, and
 * we draw everything, as Quake does.
 */
function visibleFaces(cam, level, frustum, opts) {
  const faces = [];
  const leaf = opts.eyeLeaf ?? leafAt(level.root, cam.pos);
  markVisible(level, leaf.solid || opts.noPVS ? null : leaf);
  walkTree(level.root, cam, frustum, level.mark, faces);
  return faces;
}

/** Draws the level with the z-buffer. Returns the faces in the order they were drawn. */
function renderWorld(screen, cam, level, opts = {}) {
  const frustum = frustumPlanes(cam);
  const faces = visibleFaces(cam, level, frustum, opts);
  screen.clear();
  const order = opts.backToFront ? [...faces].reverse() : faces;
  const count = Math.min(order.length, opts.limit ?? Infinity);
  for (let i = 0; i < count; i++) drawFace(screen, cam, order[i], frustum, opts.depthTest ?? true);
  return faces;
}
