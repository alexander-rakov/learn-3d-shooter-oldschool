'use strict';
/*
 * Drawing a compiled level: a front-to-back walk of the BSP tree, step 18's
 * renderNode in 3D.
 */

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
function walkTree(node, cam, frustum, out) {
  if (node.leaf || boxOutside(node.box, frustum)) return;
  const inFront = distance(node.plane, cam.pos) >= 0;
  walkTree(inFront ? node.front : node.back, cam, frustum, out);
  for (const face of node.faces) if (facesCamera(cam, face)) out.push(face);
  walkTree(inFront ? node.back : node.front, cam, frustum, out);
}

/** Draws the level. Returns the faces in the order they were drawn. */
function renderWorld(screen, cam, level, opts = {}) {
  const frustum = frustumPlanes(cam);
  const faces = [];
  walkTree(level.root, cam, frustum, faces);
  screen.clear();
  const order = opts.backToFront ? [...faces].reverse() : faces;
  const count = Math.min(order.length, opts.limit ?? Infinity);
  for (let i = 0; i < count; i++) drawFace(screen, cam, order[i], frustum, opts.depthTest ?? true);
  return faces;
}
