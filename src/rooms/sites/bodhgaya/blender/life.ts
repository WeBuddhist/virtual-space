import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Box2 } from '../../../types';
import { Gather } from './gather';
import type { Shade } from './shade';
import { BASE } from './stone';
import { away, lamplit, wind } from './trees';

// What people bring to the temple: prayer flags, garlands, mats and tables, and the men and
// women who sit in practice under the trees. Plain coloured shapes, joined by patch of ground.

interface Shape { name: string; kind: 'cloth' | 'garland' | 'figure' | 'thing'; at: number[][] }
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function material(cloth: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  m.color.setScalar(cloth ? 0.75 : 0.72);
  m.onBeforeCompile = (s) => {
    lamplit(s);
    if (cloth) {
      s.uniforms.uWind = wind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <project_vertex>', `
        {
          // held at the cord above, free at the hem below
          vec3 at = transformed;
          transformed += normal * 0.05 * sin(uWind * 2.6 + at.x * 1.9 + at.z * 1.7) * smoothstep(0.0, 1.0, fract(at.y * 0.5 + 0.25));
        }
        #include <project_vertex>`);
    }
  };
  m.customProgramCacheKey = () => `life${cloth}`;
  return m;
}

/** a decoded shape with plain numbers in it: places in metres, colours in linear light */
export function coloured(o: THREE.Mesh) {
  const src = o.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    c.fromBufferAttribute(src.attributes.color as THREE.BufferAttribute, i).convertSRGBToLinear().toArray(col, i * 3);
  }
  const g = new THREE.BufferGeometry().setIndex(src.index);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('normal', src.attributes.normal);
  return g;
}

function tint(g: THREE.BufferGeometry, hex: number) {
  const a = g.attributes.color, c = new THREE.Color(hex);
  for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b);
}

/** `free` says whether a seated figure may stay at a place (not on a visitor's mat) */
export async function life(root: THREE.Object3D, small: boolean, ways: Box2[], free: (x: number, z: number) => boolean, shade: Shade, solids: Box2[]) {
  const [gltf, shapes] = await Promise.all([loader.loadAsync(`${BASE}life${small ? '-s' : ''}.glb`), fetch(`${BASE}life.json`).then((r) => r.json() as Promise<Shape[]>)]);
  gltf.scene.updateMatrixWorld(true);
  const plain = material(false), cloth = material(true), M = new THREE.Matrix4(), v = new THREE.Vector3(), mid = new THREE.Vector3(), box = new THREE.Box3();
  const find = (name: string) => {
    const o = gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) as THREE.Mesh | undefined;
    return o?.isMesh ? coloured(o) : undefined;
  };
  const all = new Gather(small ? 60 : 40, shade);
  for (const s of shapes) {
    const light = find(`${s.name}-s`);
    if (!light) continue;
    const whole = small ? light : find(s.name) ?? light, far = find(`${s.name}-f`) ?? light;
    if (s.name === 'bag') for (const g of new Set([whole, light, far])) tint(g, 0x7a2f28); // black ones look like heads from afar
    light.computeBoundingBox();
    light.boundingBox!.getCenter(mid);
    for (const a of s.at) {
      v.copy(mid).applyMatrix4(M.fromArray(a));
      if (s.kind === 'figure' && !free(v.x, v.z)) continue;
      if (s.kind === 'thing') {
        box.copy(light.boundingBox!).applyMatrix4(M);
        const w = box.max.x - box.min.x, d = box.max.z - box.min.z;
        if (box.min.y < 0.8 && box.max.y > 0.42 && Math.min(w, d) > 0.2 && Math.max(w, d) < 5) solids.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
      }
      const near = away(ways, v.x, v.z) < 6;
      all.add(`life ${s.kind}`, s.kind === 'cloth' ? cloth : plain, near ? { levels: [whole, light, far], errors: [0, 0.022, 0.06] } : { levels: [light, far], errors: [0, 0.06] }, a, s.kind !== 'cloth');
    }
  }
  all.build(root);
}
