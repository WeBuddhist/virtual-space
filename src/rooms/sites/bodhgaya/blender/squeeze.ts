import * as THREE from 'three';

// A picture that downloads as half a megabyte fills forty in graphics memory once unpacked, and
// this site has sixty of them. Graphics chips can read pictures that stay packed (one eighth of
// the size), but which packing differs: BC1 on computers, ETC on phones. So each picture is
// packed here, by the visitor's own graphics chip, as it arrives: one small draw per size of the
// picture, whose "pixels" are the packed 4x4 blocks. Nothing extra is downloaded.

const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D src; uniform int level; uniform float top; uniform ivec2 size; out vec4 bytes;
vec3 px[16];
void fetchBlock(ivec2 b) { for (int i = 0; i < 16; i++) px[i] = texelFetch(src, min(b * 4 + ivec2(i & 3, i >> 2), size - 1), level).rgb; }
`;

// endpoints along the block's main colour axis, then one least-squares pass
const BC1 = /* glsl */ `${HEAD}
vec3 q565(vec3 c) { return vec3(round(clamp(c.r, 0., 1.) * 31.), round(clamp(c.g, 0., 1.) * 63.), round(clamp(c.b, 0., 1.) * 31.)); }
vec3 u565(vec3 q) { return q / vec3(31., 63., 31.); }
int w565(vec3 q) { return (int(q.r) << 11) | (int(q.g) << 5) | int(q.b); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy - vec2(0., top)); fetchBlock(ivec2(at.x >> 1, at.y));
  vec3 mean = vec3(0.), lo = vec3(1.), hi = vec3(0.);
  for (int i = 0; i < 16; i++) { mean += px[i]; lo = min(lo, px[i]); hi = max(hi, px[i]); }
  mean /= 16.; mat3 cov = mat3(0.);
  for (int i = 0; i < 16; i++) { vec3 d = px[i] - mean; cov += outerProduct(d, d); }
  vec3 ax = hi - lo + 1e-4;
  for (int k = 0; k < 5; k++) { ax = cov * ax; ax /= max(1e-9, max(abs(ax.x), max(abs(ax.y), abs(ax.z)))); }
  if (dot(ax, ax) < 1e-6) ax = vec3(1.);
  ax = normalize(ax); float a = 1e9, b = -1e9;
  for (int i = 0; i < 16; i++) { float t = dot(px[i] - mean, ax); a = min(a, t); b = max(b, t); }
  float inset = (b - a) / 32.; vec3 A = mean + ax * (b - inset), B = mean + ax * (a + inset);
  // least squares: the endpoints that best explain the chosen steps
  { vec3 d = A - B; float dd = max(1e-9, dot(d, d)), aa = 0., bb = 0., ab = 0.; vec3 ax2 = vec3(0.), bx2 = vec3(0.);
    for (int i = 0; i < 16; i++) { float w = round(clamp(dot(px[i] - B, d) / dd, 0., 1.) * 3.) / 3.; aa += w * w; bb += (1. - w) * (1. - w); ab += w * (1. - w); ax2 += w * px[i]; bx2 += (1. - w) * px[i]; }
    float det = aa * bb - ab * ab; if (det > .05) { A = (ax2 * bb - bx2 * ab) / det; B = (bx2 * aa - ax2 * ab) / det; } }
  vec3 qa = q565(A), qb = q565(B); int ca = w565(qa), cb = w565(qb);
  if (ca < cb) { int t = ca; ca = cb; cb = t; vec3 v = qa; qa = qb; qb = v; }
  if ((at.x & 1) == 0) { bytes = vec4(ca & 255, ca >> 8, cb & 255, cb >> 8) / 255.; return; }
  A = u565(qa); B = u565(qb); vec3 d = A - B; float dd = dot(d, d); ivec4 rows = ivec4(0);
  if (ca != cb) for (int i = 0; i < 16; i++) { int s = int(round(clamp(dot(px[i] - B, d) / dd, 0., 1.) * 3.)); int code = s == 3 ? 0 : s == 0 ? 1 : s == 2 ? 2 : 3; rows[i >> 2] |= code << ((i & 3) * 2); }
  bytes = vec4(rows) / 255.;
}`;

// two halves, each one colour and a step table of light and dark; the better way of halving wins
const ETC = /* glsl */ `${HEAD}
const vec2 T[8] = vec2[8](vec2(2., 8.), vec2(5., 17.), vec2(9., 29.), vec2(13., 42.), vec2(18., 60.), vec2(24., 80.), vec2(33., 106.), vec2(47., 183.));
bool second(int i, int flip) { return flip == 1 ? (i >> 2) > 1 : (i & 3) > 1; }
float best(vec3 c, int half_, int flip, out int table) {
  float e = 1e12; table = 0;
  for (int t = 0; t < 8; t++) { float s = 0.;
    for (int i = 0; i < 16; i++) { if (second(i, flip) != (half_ == 1)) continue; vec3 p = px[i] * 255.; float l = dot(p - c, vec3(.3333)); float m = abs(l) > (T[t].x + T[t].y) * .5 ? T[t].y : T[t].x; vec3 d = p - clamp(c + sign(l + 1e-4) * m, 0., 255.); s += dot(d, d); }
    if (s < e) { e = s; table = t; } }
  return e;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy - vec2(0., top)); fetchBlock(ivec2(at.x >> 1, at.y));
  float win = 1e12; int flip = 0, diff = 0, t1 = 0, t2 = 0; ivec3 k1 = ivec3(0), k2 = ivec3(0); vec3 c1 = vec3(0.), c2 = vec3(0.);
  for (int f = 0; f < 2; f++) {
    vec3 m1 = vec3(0.), m2 = vec3(0.); for (int i = 0; i < 16; i++) if (second(i, f)) m2 += px[i]; else m1 += px[i]; m1 /= 8.; m2 /= 8.;
    ivec3 q1 = ivec3(round(m1 * 31.)), q2 = ivec3(round(m2 * 31.)), d = q2 - q1; int df = all(greaterThanEqual(d, ivec3(-4))) && all(lessThanEqual(d, ivec3(3))) ? 1 : 0; vec3 v1, v2;
    if (df == 1) { v1 = vec3((q1 << 3) | (q1 >> 2)); v2 = vec3((q2 << 3) | (q2 >> 2)); } else { q1 = ivec3(round(m1 * 15.)); q2 = ivec3(round(m2 * 15.)); v1 = vec3(q1 * 17); v2 = vec3(q2 * 17); }
    int a, b; float e = best(v1, 0, f, a) + best(v2, 1, f, b);
    if (e < win) { win = e; flip = f; diff = df; t1 = a; t2 = b; k1 = q1; k2 = q2; c1 = v1; c2 = v2; }
  }
  if ((at.x & 1) == 0) { ivec3 h = diff == 1 ? (k1 << 3) | ((k2 - k1) & 7) : (k1 << 4) | k2; bytes = vec4(h, (t1 << 5) | (t2 << 2) | (diff << 1) | flip) / 255.; return; }
  int big = 0, neg = 0;
  for (int i = 0; i < 16; i++) { bool s = second(i, flip); vec2 t = T[s ? t2 : t1]; float l = dot(px[i] * 255. - (s ? c2 : c1), vec3(.3333)); int n = (i & 3) * 4 + (i >> 2); if (l < 0.) neg |= 1 << n; if (abs(l) > (t.x + t.y) * .5) big |= 1 << n; }
  bytes = vec4(neg >> 8, neg & 255, big >> 8, big & 255) / 255.;
}`;

export type Squeeze = (img: ImageBitmap, srgb: boolean) => Promise<THREE.Texture | null>;

/** a packer for this visitor's graphics chip, or null when it reads no packing we can make */
export function squeezer(renderer: THREE.WebGLRenderer): Squeeze | null {
  const gl = renderer.getContext();
  // (?squeeze=etc tries the phones' packing on a computer that knows both)
  const phone = import.meta.env.DEV && new URLSearchParams(location.search).get('squeeze') === 'etc';
  const bc = !phone && gl.getExtension('WEBGL_compressed_texture_s3tc') && gl.getExtension('WEBGL_compressed_texture_s3tc_srgb');
  const etc = !bc && gl.getExtension('WEBGL_compressed_texture_etc');
  if (!bc && !etc) return null;
  const uniforms = { src: { value: null as THREE.Texture | null }, level: { value: 0 }, top: { value: 0 }, size: { value: new THREE.Vector2() } };
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: bc ? BC1 : ETC,
  });
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(tri, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh), cam = new THREE.Camera();
  let turn: Promise<unknown> = Promise.resolve();

  const pack = async (img: ImageBitmap, srgb: boolean) => {
    const w = img.width, h = img.height;
    if (w % 4 || h % 4) return null;
    const raw = new THREE.Texture(img as unknown as HTMLImageElement);
    raw.flipY = false;
    raw.colorSpace = THREE.NoColorSpace;
    raw.needsUpdate = true;
    // every size of the picture, one above the other in a single target; a block is two pixels
    const sizes: { w: number; h: number; bw: number; bh: number; y: number }[] = [];
    let y = 0;
    for (let l = 0; ; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), bw = Math.ceil(lw / 4), bh = Math.ceil(lh / 4);
      sizes.push({ w: lw, h: lh, bw, bh, y });
      y += bh;
      if (lw === 1 && lh === 1) break;
    }
    const W = sizes[0].bw * 2;
    const rt = new THREE.WebGLRenderTarget(W, y, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const before = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    uniforms.src.value = raw;
    sizes.forEach((s, l) => {
      rt.viewport.set(0, s.y, s.bw * 2, s.bh);
      rt.scissor.set(0, s.y, s.bw * 2, s.bh);
      renderer.setRenderTarget(rt);
      uniforms.level.value = l;
      uniforms.top.value = s.y;
      uniforms.size.value.set(s.w, s.h);
      renderer.render(scene, cam);
    });
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
    renderer.shadowMap.autoUpdate = shadows;
    const all = new Uint8Array(W * y * 4);
    await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, y, all);
    raw.dispose();
    rt.dispose();
    const mips = sizes.map((s) => {
      const row = s.bw * 8, data = new Uint8Array(row * s.bh);
      for (let r = 0; r < s.bh; r++) data.set(all.subarray((s.y + r) * W * 4, (s.y + r) * W * 4 + row), r * row);
      return { data, width: s.w, height: s.h };
    });
    const t = new THREE.CompressedTexture(mips, w, h, bc ? THREE.RGB_S3TC_DXT1_Format : THREE.RGB_ETC2_Format);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    // once on the graphics chip, the copy in ordinary memory is of no more use
    t.onUpdate = () => { for (const m of mips) m.data = new Uint8Array(0); };
    return t;
  };
  // one at a time: only one unpacked picture is ever in graphics memory
  return (img, srgb) => {
    const p = turn.then(() => pack(img, srgb));
    turn = p.catch(() => undefined);
    return p;
  };
}
