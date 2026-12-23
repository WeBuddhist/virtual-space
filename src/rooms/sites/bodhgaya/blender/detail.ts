import * as THREE from 'three';

// Levels of detail. Every part comes with coarser copies of its triangles over the same
// vertices, one after the other in its index, each knowing how far it strays from the part in
// metres. Just before a mesh is drawn it picks the stretch to draw: the coarsest whose error
// spans no more than a pixel or two from here, and for the shadow map one that is off by
// less than the shadow's own softness. So the far side of the temple and the whole of the
// shadow map cost a small share of what stands before the visitor.

/** where a level lies in the index, how far off it is in metres, and whether it is good for shadows alone */
export type Level = [start: number, count: number, error: number, shadow?: 1];

let pixels = 1.5;
/** phones have finer dots: more of them may be off before anyone could see it */
export const spare = (k: number) => { pixels = k; };
/** metres a shadow's outline may be off by: about a dot and a half of the shadow map */
export const SHADOW = 0.09;
const eye = new THREE.Vector3(), size = new THREE.Vector2();

// The plinth and the tower stand in the middle of everything and hide half the park from
// wherever one is. What lies wholly behind either is not drawn. (Both are taken a little
// smaller than they are, so their own faces never count as hidden.)
const SOLID = [new THREE.Box3(new THREE.Vector3(-12.4, -2, -11.2), new THREE.Vector3(12.6, 5.9, 11.2)), new THREE.Box3(new THREE.Vector3(-4.4, -2, -4.4), new THREE.Vector3(4.4, 28, 4.4))];

/** whether the line from `eye` to (x, y, z) passes through the box */
function through(s: THREE.Box3, x: number, y: number, z: number) {
  let a = 0, b = 1;
  const d = [x - eye.x, y - eye.y, z - eye.z], o = [eye.x, eye.y, eye.z], lo = [s.min.x, s.min.y, s.min.z], hi = [s.max.x, s.max.y, s.max.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) return false; continue; }
    const p = (lo[i] - o[i]) / d[i], q = (hi[i] - o[i]) / d[i];
    a = Math.max(a, Math.min(p, q));
    b = Math.min(b, Math.max(p, q));
    if (a >= b) return false;
  }
  return true;
}

function hidden(box: THREE.Box3) {
  const { min: p, max: q } = box;
  return SOLID.some((s) => {
    if (s.containsPoint(eye) || s.intersectsBox(box)) return false;
    // the region behind a box is convex: if all eight corners are in it, so is everything between them
    for (let i = 0; i < 8; i++) if (!through(s, i & 1 ? q.x : p.x, i & 2 ? q.y : p.y, i & 4 ? q.z : p.z)) return false;
    return true;
  });
}

/** `box`: where the mesh is, in its own axes (all its copies together) */
export function detail(m: THREE.Mesh, levels: Level[], box?: THREE.Box3) {
  const g = m.geometry;
  g.setDrawRange(levels[0][0], levels[0][1]);
  if (!box) {
    if (!g.boundingBox) g.computeBoundingBox();
    box = g.boundingBox!;
  }
  const draw = (most: number, shadow: boolean) => {
    let k = 0;
    levels.forEach((l, i) => { if (l[2] <= most && (shadow || !l[3])) k = i; });
    g.setDrawRange(levels[k][0], levels[k][1]);
  };
  let place: THREE.Box3 | undefined;
  m.onBeforeRender = (renderer, _scene, camera) => {
    const c = camera as THREE.PerspectiveCamera;
    if (!c.isPerspectiveCamera) return draw(0, false);
    place ??= box.clone().applyMatrix4(m.matrixWorld); // the temple does not move
    eye.setFromMatrixPosition(c.matrixWorld);
    if (hidden(place)) return g.setDrawRange(levels[0][0], 0);
    const px = (2 * Math.tan((c.fov * Math.PI) / 360)) / c.zoom / Math.max(1, renderer.getDrawingBufferSize(size).y);
    draw(pixels * px * place.distanceToPoint(eye), false);
  };
  m.onBeforeShadow = () => draw(SHADOW, true);
}

/** a part cut into blocks, so that what is out of sight costs nothing and each block has its own level; all share the part's vertices */
export function blocks(g: THREE.BufferGeometry): { g: THREE.BufferGeometry; levels: Level[] }[] {
  const list = (g.userData.blocks as Level[][] | undefined) ?? [[[0, g.index!.count, 0]]];
  if (list.length === 1) return [{ g, levels: list[0] }];
  const pos = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  return list.filter((l) => l[0][1]).map((levels) => {
    const b = new THREE.BufferGeometry().setIndex(g.index);
    for (const [name, a] of Object.entries(g.attributes)) b.setAttribute(name, a);
    b.boundingBox = new THREE.Box3();
    for (const [start, count] of levels) for (let i = start; i < start + count; i++) b.boundingBox.expandByPoint(v.fromBufferAttribute(pos, g.index!.getX(i)));
    b.boundingSphere = b.boundingBox.getBoundingSphere(new THREE.Sphere());
    return { g: b, levels };
  });
}
