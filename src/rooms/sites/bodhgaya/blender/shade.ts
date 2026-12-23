import * as THREE from 'three';
import { SHADOW, type Level } from './detail';

// What throws the shadows. Every wall, railing and stupa would have to be drawn once more for
// the sun's shadow map, a hundred and more draws each time. Their coarsest shapes joined by
// patch of ground throw the same shadows (the map cannot show the difference) in a handful.

const PATCH = 26;
const none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });

export class Shade {
  private waiting: { m: THREE.Mesh; levels: Level[] }[] = [];

  /** the mesh throws its own shadow until `build` takes it over */
  add(m: THREE.Mesh, levels: Level[]) { if (m.castShadow) this.waiting.push({ m, levels }); }

  build(root: THREE.Object3D) {
    const patches = new Map<string, { pos: number[]; ix: number[] }>(), v = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { m, levels } of this.waiting) {
      const g = m.geometry, p = g.attributes.position, index = g.index!;
      const [start, count] = levels.reduce((a, b) => (b[2] <= SHADOW ? b : a));
      m.updateMatrix(); // these all stand directly in the temple's own group
      if (!g.boundingBox) g.computeBoundingBox();
      g.boundingBox!.getCenter(c).applyMatrix4(m.matrix);
      const key = `${Math.floor(c.x / PATCH)},${Math.floor(c.z / PATCH)}`;
      let to = patches.get(key);
      if (!to) patches.set(key, (to = { pos: [], ix: [] }));
      const at = new Map<number, number>();
      for (let i = start; i < start + count; i++) {
        const from = index.getX(i);
        let k = at.get(from);
        if (k === undefined) {
          at.set(from, (k = to.pos.length / 3));
          v.fromBufferAttribute(p, from).applyMatrix4(m.matrix);
          to.pos.push(v.x, v.y, v.z);
        }
        to.ix.push(k);
      }
      m.castShadow = false;
    }
    this.waiting = [];
    for (const { pos, ix } of patches.values()) {
      const g = new THREE.BufferGeometry().setIndex(ix);
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(g, none);
      m.name = 'shade';
      m.castShadow = true;
      m.raycast = () => {};
      // nothing to see of it in the picture itself
      m.onBeforeRender = () => g.setDrawRange(0, 0);
      m.onBeforeShadow = () => g.setDrawRange(0, ix.length);
      root.add(m);
    }
  }
}
