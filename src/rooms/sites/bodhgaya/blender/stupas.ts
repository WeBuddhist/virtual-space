import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Box2 } from '../../../types';
import type { Level } from './detail';
import { Gather } from './gather';
import type { Shade } from './shade';
import { coloured } from './life';
import { BASE, geometries, picture, stone } from './stone';
import { away, lamplit } from './trees';

// The votive stupas: some fifty different ones, close to eight hundred in all. Those beside the
// ways visitors walk are drawn with their pictures; whatever
// stands on the walkable ground becomes a solid. The many farther off are plain coloured shapes.
// All are joined by patch of garden, so that hundreds of them cost a few draws.

interface Kind { name: string; at: number[][]; lo: number[]; hi: number[] }

/** one level of a shape, with the vertices all its levels share */
function part(g: THREE.BufferGeometry, [start, count]: Level) {
  const b = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(g.index!.array.slice(start, start + count), 1));
  for (const [name, a] of Object.entries(g.attributes)) b.setAttribute(name, a);
  return b;
}

export async function stupas(root: THREE.Object3D, small: boolean, solids: Box2[], bounds: Box2, ways: Box2[], shade: Shade) {
  const [geos, plain, kinds, map, nor] = await Promise.all([
    geometries(`stupas${small ? '-s' : ''}`), new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}stupafar.glb`),
    fetch(`${BASE}stupas.inst.json`).then((r) => r.json() as Promise<Kind[]>),
    picture('stupas-c', true, !small), picture('stupas-n', false, !small),
  ]);
  plain.scene.updateMatrixWorld(true);
  const mat = stone(map, nor, { joined: true }), M = new THREE.Matrix4(), box = new THREE.Box3();
  const far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.55 });
  far.color.setScalar(0.62);
  far.onBeforeCompile = (s) => lamplit(s);
  const rest = new Gather(small ? 80 : 44, shade), next = new Gather(small ? 26 : 20, shade);
  const [near, mid] = small ? [3, 9] : [9, 26];
  for (const geo of geos) {
    const kind = kinds[Number(geo.name)];
    if (!kind?.at.length) continue;
    const [fair, low] = ['', '-low'].map((s) => {
      const o = plain.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(geo.name + s)) as THREE.Mesh | undefined;
      return o?.isMesh ? coloured(o) : undefined;
    });
    const close: number[][] = [];
    for (const a of kind.at) {
      box.min.fromArray(kind.lo); box.max.fromArray(kind.hi);
      box.applyMatrix4(M.fromArray(a));
      const x = (box.min.x + box.max.x) / 2, z = (box.min.z + box.max.z) / 2, sides = [box.max.x - box.min.x, box.max.z - box.min.z], tall = box.max.y - box.min.y;
      const inside = box.max.x > bounds.x0 && box.min.x < bounds.x1 && box.max.z > bounds.z0 && box.min.z < bounds.z1;
      if (inside && box.min.y < 1.2 && box.max.y > 0.35 && Math.min(...sides) > 0.2 && Math.max(...sides) < 12) solids.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
      const d = away(ways, x, z) / Math.max(0.6, Math.min(2, tall / 2));
      if (d < near || !fair) { close.push(a); continue; }
      // the ground under every stupa already has its contact shade, so the far ones need cast none
      if (d < mid) rest.add('stupa far', far, { levels: [fair, low ?? fair], errors: [0, 0.05] }, a, true);
      else rest.add('stupa far', far, { levels: [low ?? fair], errors: [0] }, a, false);
    }
    const levels = (geo.userData.blocks as Level[][] | undefined)?.[0].filter((l) => !l[3]) ?? [[0, geo.index!.count, 0]];
    const whole = { levels: levels.map((l) => part(geo, l)), errors: levels.map((l) => l[2]) };
    for (const a of close) next.add('stupa', mat, whole, a, true);
  }
  next.build(root);
  rest.build(root);
}
