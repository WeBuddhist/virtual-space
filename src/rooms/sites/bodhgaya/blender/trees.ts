import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Box2 } from '../../../types';
import { Gather } from './gather';
import type { Shade } from './shade';
import { LIT, lit } from './night';
import { BASE, picture } from './stone';

// The gardens' trees and shrubs: every one stands where the Blender model has it. A tree is a
// light trunk and a few hundred leaf cards, each a photographed spray of the model's own
// leaves; the cards are lit as one round crown, so they read as a mass and not as sheets.

type Places = Record<string, number[][]>;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const wind = { value: 0 };

function plain(m: THREE.Mesh) {
  const src = m.geometry, n = src.attributes.position.count, v = new THREE.Vector3();
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 3);
  const turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), wood = /wood/.test(m.name), lin = (x: number) => (wood ? x ** 2.2 : x) * 255;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(turn).normalize().toArray(nor, i * 3);
    uv[i * 2] = src.attributes.uv.getX(i); uv[i * 2 + 1] = src.attributes.uv.getY(i);
    const c = src.attributes.color;
    col[i * 3] = lin(c.getX(i)); col[i * 3 + 1] = lin(c.getY(i)); col[i * 3 + 2] = lin(c.getZ(i));
  }
  const g = new THREE.BufferGeometry().setIndex(src.index);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  return g;
}

/** lets a plain material take the evening's lamplight; copies or not */
export function lamplit(s: THREE.WebGLProgramParametersWithUniforms, k = 1) {
  lit(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSite;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sitePos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        sitePos = instanceMatrix * sitePos;
      #endif
      vSite = (modelMatrix * sitePos).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSite;\n' + LIT)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * lampLight(vSite, normal) * ${k.toFixed(2)};`);
}

function leafMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.32, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.5 });
  m.color.setRGB(0.21, 0.24, 0.15);
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    lamplit(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <project_vertex>', `
      {
        vec3 at = transformed;
        #ifdef USE_INSTANCING
          at += instanceMatrix[3].xyz;
        #endif
        transformed.xz += 0.028 * vec2(sin(uWind * 1.3 + at.x * 0.7 + at.y), cos(uWind * 1.1 + at.z * 0.8 + at.y * 0.6)) * smoothstep(0.3, 4.0, transformed.y);
      }
      #include <project_vertex>`);
    // both sides of a card belong to the same crown: keep its outward normal; leaves glow a little against the sun
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal + 1e-5);\nvec3 nonPerturbedNormal = normal;\nfloat faceDirection = 1.0;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.04;') // a crown's normal may face away from the eye: no glare from that
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.3) * directionalLights[0].color * 0.045 * (1.0 + max(0.0, -dot(normal, directionalLights[0].direction)) * 2.0);
        #endif`);
  };
  return m;
}

/** metres from a point to where visitors walk */
export const away = (ways: Box2[], x: number, z: number) => Math.min(...ways.map((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))));

export async function plant(root: THREE.Object3D, ways: Box2[], small: boolean, shade: Shade) {
  const [gltf, places, leaves] = await Promise.all([
    loader.loadAsync(`${BASE}trees${small ? '-s' : ''}.glb`),
    fetch(`${BASE}trees.json`).then((r) => r.json() as Promise<{ trees: Places; shrubs: Places }>),
    picture('leaves', true, false, true),
  ]);
  gltf.scene.updateMatrixWorld(true);
  const fab = new Map<string, THREE.BufferGeometry>();
  const need = (name: string) => {
    let g = fab.get(name);
    if (!g) {
      const o = gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) as THREE.Mesh | undefined;
      if (!o) return undefined;
      fab.set(name, (g = plain(o)));
    }
    return g;
  };
  const leaf = leafMaterial(leaves.tex);
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  bark.onBeforeCompile = (s) => lamplit(s);
  // Whole trunks where visitors come close, light ones behind them. The far trees cast no
  // shadow. Shrubs, hedges and flowers are the least of it: always the one shape.
  // (leaves are cut out of their cards, so they throw their own shadows; see shade.ts)
  const all = new Gather(small ? 64 : 40), trunks = new Gather(small ? 64 : 40, shade);
  const [close, dim] = small ? [0, 9] : [13, 34];
  for (const [kind, at] of Object.entries(places.trees)) {
    const [w, w1, w2] = ['', '-s', '-f'].map((s) => need(`${kind}/wood${s}`)), c = need(`${kind}/cards`), c1 = need(`${kind}/cards-s`) ?? c;
    for (const a of at) {
      const d = away(ways, a[12], a[14]), shadow = d < dim;
      if (w1) trunks.add('wood', bark, w && d < close ? { levels: [w, w1, w2 ?? w1], errors: [0, 0.05, 0.16] } : { levels: [w1, w2 ?? w1], errors: [0, 0.09] }, a, shadow);
      if (c1) all.add('cards', leaf, !c || small || !shadow ? { levels: [c1], errors: [0] } : { levels: [c, c1], errors: [0, 0.05] }, a, shadow);
    }
  }
  for (const [kind, at] of Object.entries(places.shrubs)) {
    const g = need(`shrub/${kind}`);
    if (g) for (const a of at) all.add('shrubs', leaf, { levels: [g], errors: [0] }, a, false);
  }
  trunks.build(root);
  all.build(root);
}
