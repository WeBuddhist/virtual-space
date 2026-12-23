import * as THREE from 'three';

// Evening. The model has some fifty lamps: floodlights at the foot of the walls, the park's lamp
// posts, small lamps round the court. Far too many for a phone to add up at every point, so
// their light is summed beforehand into a coarse block of air: how much arrives at each place,
// and from where. Every material then needs a single look into that block.
// Axes here are the site's: x east, y up, z south.

const POSTS: [x: number, y: number, z: number, size: number][] = [
  [52.25, 8.25, 5.4, 1.3], [53.6, 8.21, -6.6, 1.3], [42.3, 4.82, 4.02, 1], [41.8, 4.82, -3.55, 1], [33.5, 4.82, -3.75, 1], [53, 5.17, 12, 1], [33.2, 5.17, 20.5, 1],
  [26.6, 5.17, 30.5, 1], [33.6, 5.17, 38, 1], [33.6, 5.17, 50, 1], [33.4, 5.02, -24, 1], [33.4, 5.12, -40, 1], [70.4, 9.72, 6, 1], [70.4, 9.72, -5.8, 1], [-2.57, 3.8, 33.2, 0.6],
];

const X0 = -58, X1 = 82, Z0 = -56, Z1 = 56, TOP = 58, NX = 94, NZ = 76, NY = 22, MOST = 24;
const empty = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
empty.type = THREE.HalfFloatType;
empty.needsUpdate = true;

/** 0 by day … 1 at night */
export const flood = { value: 0 };
const field = { value: empty };

/** hand a material's shader the block of light */
export function lit(s: { uniforms: Record<string, THREE.IUniform> }) {
  s.uniforms.uFlood = flood;
  s.uniforms.uField = field;
}
/** GLSL: light arriving at p (site axes) on a face looking along n (view axes) */
export const LIT = /* glsl */ `
uniform float uFlood;
uniform highp sampler3D uField;
vec3 lampLight(vec3 p, vec3 n) {
  if (uFlood < 0.002) return vec3(0.0);
  vec4 f = texture(uField, vec3((p.x - ${X0.toFixed(1)}) / ${(X1 - X0).toFixed(1)}, (p.z - ${Z0.toFixed(1)}) / ${(Z1 - Z0).toFixed(1)}, sqrt(clamp(p.y / ${TOP.toFixed(1)}, 0.0, 1.0))));
  return vec3(1.0, 0.70, 0.36) * (uFlood * max(0.0, 0.2 * f.w + 0.8 * dot(n, (viewMatrix * vec4(f.xyz, 0.0)).xyz)));
}`;

let begun = false;
/** fetch the sums the first time evening comes (scripts/mahabodhi/night.mjs makes them) */
async function measure() {
  begun = true;
  try {
    const got = await fetch('/models/mahabodhi/night.bin');
    if (!got.ok || !got.body) throw new Error(`${got.status}`);
    const raw = new Uint8Array(await new Response(got.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const n = raw.length / 4, data = new Uint16Array(raw.length), half = THREE.DataUtils.toHalfFloat;
    for (let i = 0, x = 0, y = 0, z = 0, s = 0; i < n; i++) {
      x = (x + raw[i]) & 255; y = (y + raw[n + i]) & 255; z = (z + raw[2 * n + i]) & 255; s = (s + raw[3 * n + i]) & 255;
      const e = MOST * (s / 255) ** 2, k = e / 127.5;
      data[i * 4] = half(k * (x - 127.5)); data[i * 4 + 1] = half(k * (y - 127.5)); data[i * 4 + 2] = half(k * (z - 127.5)); data[i * 4 + 3] = half(e);
    }
    const t = new THREE.Data3DTexture(data, NX, NZ, NY);
    t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    field.value = t;
  } catch (e) { console.warn('mahabodhi: evening lamps', e); }
}

/** the lamps themselves, seen: a soft glow at the head of every post */
export function lampGlow(root: THREE.Object3D) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,246,224,1)'); r.addColorStop(0.1, 'rgba(255,226,170,.7)'); r.addColorStop(0.22, 'rgba(255,190,110,.12)'); r.addColorStop(0.5, 'rgba(255,180,100,.025)'); r.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(POSTS.flatMap(([x, y, z]) => [x, y - 0.2, z]), 3)), mat);
  points.name = 'lamps';
  points.raycast = () => {};
  root.add(points);
  return (night: number) => {
    if (night > 0.02 && !begun) void measure();
    const on = THREE.MathUtils.smoothstep(night, 0.08, 0.55); // the lamps go on while the sky is still blue
    flood.value = on * 1.8;
    points.visible = on > 0.02;
    mat.opacity = on;
  };
}
