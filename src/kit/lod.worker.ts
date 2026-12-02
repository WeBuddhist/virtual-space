import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

// Builds the levels of detail for kit/lod.ts, off the main thread so the visitor never
// feels it. First the mesh is welded: most of the site's geometry repeats every corner
// for each triangle that meets there, and simplification needs to know which corners
// are the same. The welded mesh is itself the finest level (it draws exactly as the
// original, with about half the vertices to shade); then it is simplified to each error
// target in turn, and every level shares the welded vertices.

type Numbers = Float32Array | Float64Array | Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array;
export interface Attribute { array: Numbers; itemSize: number; normalized: boolean }
export interface LodJob { id: number; attributes: Record<string, Attribute>; index: Uint16Array | Uint32Array | null; errors: number[] }
export interface LodLevel { index: Uint16Array | Uint32Array; error: number }
export interface LodResult { id: number; attributes: Record<string, Attribute>; levels: LodLevel[] }

/** small errors keep hard edges and texture seams; larger ones may collapse across them */
const SEAMLESS_UNTIL = 0.025;
/** a coarser level must drop at least this share of the previous one's triangles */
const WORTH = 0.2;

/** the same vertex to within a tenth of a millimetre, or of a normal's or texture coordinate's 1/10000 */
function weld(attributes: Record<string, Attribute>, index: Uint16Array | Uint32Array | null) {
  const names = Object.keys(attributes);
  const n = attributes.position.array.length / attributes.position.itemSize;
  const stride = names.reduce((s, k) => s + attributes[k].itemSize, 0);
  // every vertex quantized, for hashing and comparing
  const keys = new Int32Array(n * stride);
  let o = 0;
  for (let i = 0; i < n; i++) {
    for (const k of names) {
      const { array, itemSize } = attributes[k];
      const q = array instanceof Float32Array || array instanceof Float64Array ? 1e4 : 1;
      for (let c = 0; c < itemSize; c++) keys[o++] = Math.round(array[i * itemSize + c] * q) | 0;
    }
  }
  const size = 1 << Math.ceil(Math.log2(n * 2 + 1));
  const table = new Int32Array(size).fill(-1);
  const remap = new Uint32Array(n);
  const first: number[] = [];
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (let c = 0; c < stride; c++) h = Math.imul(h ^ keys[i * stride + c], 16777619);
    for (let s = (h >>> 0) & (size - 1); ; s = (s + 1) & (size - 1)) {
      const e = table[s];
      if (e < 0) { table[s] = i; remap[i] = first.length; first.push(i); break; }
      let same = true;
      for (let c = 0; c < stride && same; c++) same = keys[e * stride + c] === keys[i * stride + c];
      if (same) { remap[i] = remap[e]; break; }
    }
  }
  const welded: Record<string, Attribute> = {};
  for (const k of names) {
    const { array, itemSize, normalized } = attributes[k];
    const out = new (array.constructor as new (n: number) => Numbers)(first.length * itemSize);
    first.forEach((src, j) => { for (let c = 0; c < itemSize; c++) out[j * itemSize + c] = array[src * itemSize + c]; });
    welded[k] = { array: out, itemSize, normalized };
  }
  const triangles = index ? Uint32Array.from(index, (v) => remap[v]) : remap;
  return { welded, triangles, count: first.length };
}

/** positions as plain floats, stride 3, as the simplifier wants them */
function positions({ array, itemSize, normalized }: Attribute, count: number) {
  if (array instanceof Float32Array && itemSize === 3) return array;
  const max = !normalized ? 1
    : array instanceof Int8Array ? 127 : array instanceof Uint8Array ? 255
    : array instanceof Int16Array ? 32767 : array instanceof Uint16Array ? 65535 : 1;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < Math.min(3, itemSize); c++) {
      const v = array[i * itemSize + c] / max;
      out[i * 3 + c] = normalized ? Math.max(-1, v) : v;
    }
  }
  return out;
}

/**
 * Drop triangles with no area. They draw nothing, but their corners carry a normal of zero
 * length (the face had none), and a simplified triangle that kept such a corner would
 * shade as NaN, which the bloom then spreads over the whole screen.
 */
function solid(tris: Uint32Array, pos: Float32Array) {
  const out = new Uint32Array(tris.length);
  let n = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz > 1e-18) { out[n++] = tris[t]; out[n++] = tris[t + 1]; out[n++] = tris[t + 2]; }
  }
  return out.slice(0, n);
}

/** any corner still without a usable normal takes the normal of a face it belongs to */
function mendNormals(tris: Uint32Array, pos: Float32Array, normal: Attribute | undefined) {
  if (!normal || !(normal.array instanceof Float32Array) || normal.itemSize !== 3) return;
  const nor = normal.array;
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const v = tris[t + k] * 3;
      const len = Math.hypot(nor[v], nor[v + 1], nor[v + 2]);
      if (len > 1e-6 && Number.isFinite(len)) continue;
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const l = Math.hypot(cx, cy, cz) || 1;
      nor[v] = cx / l; nor[v + 1] = cy / l; nor[v + 2] = cz / l;
    }
  }
}

async function build(job: LodJob): Promise<LodResult> {
  await MeshoptSimplifier.ready;
  const { welded, triangles: all, count } = weld(job.attributes, job.index);
  const pos = positions(welded.position, count);
  const triangles = solid(all, pos);
  mendNormals(triangles, pos, welded.normal);
  const small = count < 65536;
  const pack = (a: Uint32Array) => (small ? Uint16Array.from(a) : a);
  const levels: LodLevel[] = [{ index: pack(triangles), error: 0 }];
  let last = triangles.length;
  for (const target of job.errors) {
    const flags: ('ErrorAbsolute' | 'Prune' | 'Permissive')[] = ['ErrorAbsolute', 'Prune'];
    if (target > SEAMLESS_UNTIL) flags.push('Permissive');
    const [index, error] = MeshoptSimplifier.simplify(triangles, pos, 3, 0, target, flags);
    if (index.length > last * (1 - WORTH)) continue;
    // pieces smaller than the error are pruned away, and a mesh left with nothing is not
    // drawn at all from where that error no longer shows
    const off = index.length ? error : target;
    levels.push({ index: pack(index), error: Math.max(off, levels[levels.length - 1].error) });
    last = index.length;
    if (!index.length) break;
  }
  return { id: job.id, attributes: welded, levels };
}

self.onmessage = async (e: MessageEvent<LodJob>) => {
  let result: LodResult;
  try {
    result = await build(e.data);
  } catch (err) {
    console.warn('level of detail failed', err);
    result = { id: e.data.id, attributes: {}, levels: [] };
  }
  const transfer = [...Object.values(result.attributes).map((a) => a.array.buffer), ...result.levels.map((l) => l.index.buffer)];
  self.postMessage(result, { transfer: transfer as Transferable[] });
};
