import { GRAIN, GRAIN_HEAD, MARBLE, MARBLE_HEAD, grainUniforms, marbleUniforms } from './marble';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Look } from './looks';
import { squeezer, type Squeeze } from './squeeze';
import { losses } from './recover';
import { LIT, lit } from './night';

// Loading and lighting of the parts made from the Blender model (blender/bodhgaya/web).
// Every part is a light mesh with two pictures: its colour with the contact shade already in
// it, and its fine relief as a normal map in the part's own axes, so the carving answers to
// the sun although the mesh under it is simple.

export const BASE = '/models/mahabodhi/';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const images = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
/** A file of shapes. The build zips them (vite.config.ts), which saves visitors a third of the
 *  way; the development server hands them out as they are. */
export async function glb(file: string) {
  const got = await fetch(`${BASE}${file}.glb`);
  if (!got.ok) throw new Error(`${file}: ${got.status}`);
  let data = await got.arrayBuffer();
  const [a, b] = new Uint8Array(data, 0, 2);
  if (a === 0x1f && b === 0x8b) {
    if (typeof DecompressionStream === 'function') data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    // (iPhones before iOS 16.4)
    else data = (await import('three/examples/jsm/libs/fflate.module.js')).gunzipSync(new Uint8Array(data)).slice().buffer as ArrayBuffer;
  }
  return loader.parseAsync(data, BASE);
}

const geometry = new Map<string, Promise<THREE.BufferGeometry[]>>();
/** the meshes of a part, in order */
export function geometries(file: string): Promise<THREE.BufferGeometry[]> {
  let p = geometry.get(file);
  if (!p) {
    p = glb(file).then((gltf) => {
      const out: THREE.BufferGeometry[] = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // positions are stored as small integers; the node holds their scale
        const src = m.geometry, a = src.attributes.position, v = new THREE.Vector3();
        const pos = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3);
        const g = new THREE.BufferGeometry().setIndex(src.index);
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const uv = src.attributes.uv;
        const u = new Float32Array(uv.count * 2);
        for (let i = 0; i < uv.count; i++) { u[i * 2] = uv.getX(i); u[i * 2 + 1] = uv.getY(i); }
        g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
        // the light comes from the normal map; a plain normal keeps three's shaders satisfied
        g.computeVertexNormals();
        g.name = m.name;
        g.userData.blocks = m.userData.blocks;
        out.push(g);
      });
      return out;
    });
    geometry.set(file, p);
  }
  return p;
}

type Slot = 'map' | 'normalMap' | 'metalnessMap';
/** a picture on its way to one or more materials; the full-size one can follow the small one */
export interface Picture { tex: THREE.Texture; name: string; srgb: boolean; users: { mat: THREE.MeshStandardMaterial; slot: Slot }[] }
const waiting: Picture[] = [];
let squeeze: Squeeze | null = null;
/** call once, before any picture: lets the visitor's graphics chip keep them packed */
export function packWith(renderer?: THREE.WebGLRenderer) {
  const off = losses() > 0 || (import.meta.env.DEV && new URLSearchParams(location.search).get('squeeze') === '0');
  squeeze = renderer && !off ? squeezer(renderer) : null;
}

async function texture(file: string, srgb: boolean, alpha: boolean) {
  const img = (await images.loadAsync(file)) as unknown as ImageBitmap;
  const packed = squeeze && !alpha ? await squeeze(img, srgb).catch((e) => (console.warn('mahabodhi: packing', file, e), null)) : null;
  if (packed) img.close();
  const t = packed ?? new THREE.Texture(img as unknown as HTMLImageElement);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** a picture: the half-size one first; `sharpen` brings the full one later where it is wanted */
export async function picture(name: string, srgb: boolean, full: boolean | 'at once', alpha = false): Promise<Picture> {
  const p: Picture = { tex: await texture(`${BASE}${name}${full === 'at once' ? '' : '-s'}.webp`, srgb, alpha), name, srgb, users: [] };
  if (full === true) waiting.push(p);
  return p;
}

/** swap in the full-size pictures, one at a time so that no frame waits on them */
export async function sharpen() {
  while (waiting.length) {
    const p = waiting.shift()!;
    if (!p.users.length) continue;
    const next = await texture(`${BASE}${p.name}.webp`, p.srgb, false).catch(() => null);
    if (!next) continue;
    await new Promise((r) => requestAnimationFrame(r));
    const old = p.tex;
    next.wrapS = old.wrapS;
    next.wrapT = old.wrapT;
    p.tex = next;
    for (const { mat, slot } of p.users) mat[slot] = next;
    old.dispose();
  }
}

export interface StoneOptions { /** copies joined into one mesh: the `turn` of each is a quaternion at its vertices */ joined?: boolean; look?: Look; roughness?: number; metal?: boolean; flood?: number; side?: THREE.Side; tint?: number; /** the marble floor: fine veins and joints from close by */ marble?: boolean; /** how pitted from close by: 1 old stone, 0 smooth */ rough?: number }

/** A flat capture sees the sides of a projecting stone edge-on, as one stretched line of pixels.
 *  There the picture is read along the depth instead, so those faces carry stone at its true size. */
const SIDES = `
  vec3 gn = cross(dFdx(vPart), dFdy(vPart));
  gn /= max(length(gn), 1e-9); // a face too small to have a direction must not become a hole in the picture
  float edgeOn = 1.0 - smoothstep(0.16, 0.42, abs(dot(gn, uFront)));
  float deep = dot(vPart, uFront) - uFrame.x;
  float across = step(abs(dot(gn, uUp)), abs(dot(gn, uRight)));
  vec2 sideUv = vMapUv + vec2(across * deep / uFrame.y, (1.0 - across) * deep / uFrame.z);`;

/** the material of a baked part; `copies` when it is drawn as an InstancedMesh */
export function stone(colour: Picture, relief: Picture, o: StoneOptions = {}, metal?: Picture) {
  const map = colour.tex, normalMap = relief.tex, metalnessMap = metal?.tex;
  const m = new THREE.MeshStandardMaterial({
    map, normalMap, normalMapType: THREE.ObjectSpaceNormalMap,
    roughness: o.roughness ?? 0.92, metalness: metalnessMap ? 1 : 0, metalnessMap: metalnessMap ?? null,
    color: new THREE.Color().setScalar(o.tint ?? 0.62), envMapIntensity: 0.55, side: o.side ?? THREE.FrontSide, shadowSide: THREE.DoubleSide,
  });
  colour.users.push({ mat: m, slot: 'map' });
  relief.users.push({ mat: m, slot: 'normalMap' });
  metal?.users.push({ mat: m, slot: 'metalnessMap' });
  const strength = o.flood ?? 1, look = o.look, joined = !!o.joined;
  if (look) map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  // what differs from part to part goes in as numbers, so that all parts share one program
  const own: Record<string, THREE.IUniform> = { uLamp: { value: strength }, uRough: { value: o.rough ?? 1 } };
  if (look) Object.assign(own, { uFront: { value: new THREE.Vector3(...look.f) }, uUp: { value: new THREE.Vector3(...look.u) }, uRight: { value: new THREE.Vector3(...look.r) }, uFrame: { value: new THREE.Vector3(look.d, look.w, look.h) } });
  Object.assign(own, o.marble ? marbleUniforms() : grainUniforms());
  const close = o.marble ? MARBLE : GRAIN;
  m.onBeforeCompile = (s) => {
    lit(s);
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSite;\nvarying vec3 vPart;\n#ifdef USE_INSTANCING\nvarying mat3 vTurn;\n#endif' + (joined ? '\nattribute vec4 turn;\nvarying vec4 vQuat;' : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vPart = transformed;${joined ? ' vQuat = turn;' : ''}
        vec4 sitePos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sitePos = instanceMatrix * sitePos; vTurn = mat3(instanceMatrix);
        #endif
        vSite = (modelMatrix * sitePos).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSite;\nvarying vec3 vPart;\n#ifdef USE_INSTANCING\nvarying mat3 vTurn;\n#endif\n' + (joined ? 'varying vec4 vQuat;\n' : '') + 'uniform float uLamp;\n' + (look ? 'uniform vec3 uFront, uUp, uRight, uFrame;\n' : '') + (o.marble ? MARBLE_HEAD : GRAIN_HEAD) + LIT)
      .replace('#include <map_fragment>', look ? `${SIDES}
        diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, sideUv, 1.5), edgeOn * 0.85);${close}` : `#include <map_fragment>${close}`)
      // a copy's turn applies to its normals too (three leaves object-space maps alone here)
      .replace('#include <normal_fragment_maps>', `
        normal = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 0.9999;
        ${look ? 'normal = normalize(mix(normal, gn, edgeOn * 0.45));' : ''}
        #ifdef DOUBLE_SIDED
          normal *= faceDirection;
        #endif
        #ifdef USE_INSTANCING
          normal = vTurn * normal;
        #endif
        ${joined ? 'normal += 2.0 * cross(vQuat.xyz, cross(vQuat.xyz, normal) + vQuat.w * normal);' : ''}
        normal = normalize(normalMatrix * normal);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * lampLight(vSite, normal) * uLamp;`);
  };
  m.customProgramCacheKey = () => `stone${joined}${!!look}${!!o.marble}`;
  return m;
}
