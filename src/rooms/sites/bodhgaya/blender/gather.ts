import * as THREE from 'three';
import { detail, type Level } from './detail';
import type { Shade } from './shade';

// Hundreds of small things stand about the park: stupas, trees, people, garlands. A draw for
// every kind would each time send all its copies, seen or not. Joined by patch of ground
// instead, what is out of sight is left out, and a patch far away is drawn from lighter shapes.

/** one shape at its several levels, finest first; `errors` in metres, the first is 0 */
export interface Shapes { levels: THREE.BufferGeometry[]; errors: number[] }
interface Item { s: Shapes; at: number[] }

export class Gather {
  private groups = new Map<string, { mat: THREE.Material; name: string; shadow: boolean; list: Item[] }>();
  constructor(private readonly patch = 40, private readonly shade?: Shade) {}

  add(name: string, mat: THREE.Material, s: Shapes, at: number[], shadow: boolean) {
    const key = [name, mat.uuid, shadow, s.levels.length, Math.floor(at[12] / this.patch), Math.floor(at[14] / this.patch)].join();
    let g = this.groups.get(key);
    if (!g) this.groups.set(key, (g = { mat, name, shadow, list: [] }));
    g.list.push({ s, at });
  }

  /** `receive`: whether the joined things take shadows themselves */
  build(root: THREE.Object3D, receive = true) {
    for (const { mat, name, shadow, list } of this.groups.values()) {
      const { g, levels } = joined(list);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadow;
      m.receiveShadow = receive;
      m.name = name;
      detail(m, levels);
      this.shade?.add(m, levels);
      root.add(m);
    }
    this.groups.clear();
  }
}

/** whether a level brings its own vertices, rather than using those of the level before it */
const fresh = (s: Shapes, l: number) => !l || s.levels[l].attributes.position !== s.levels[l - 1].attributes.position;

function joined(list: Item[]): { g: THREE.BufferGeometry; levels: Level[] } {
  let nv = 0;
  const depth = list[0].s.levels.length, count = new Array<number>(depth).fill(0), error = new Array<number>(depth).fill(0);
  for (const { s } of list) s.levels.forEach((g, l) => {
    if (fresh(s, l)) nv += g.attributes.position.count;
    count[l] += g.index!.count;
    error[l] = Math.max(error[l], s.errors[l]);
  });
  const total = count.reduce((a, b) => a + b, 0), { uv: uvs, color: tinted } = list[0].s.levels[0].attributes;
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = tinted ? new Uint16Array(nv * 4) : null, uv = uvs ? new Float32Array(nv * 2) : null, turn = uvs && !tinted ? new Int16Array(nv * 4) : null, ix = nv > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  const start = count.map((_, l) => count.slice(0, l).reduce((a, b) => a + b, 0)), to = [...start], N = new THREE.Matrix3(), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  let o = 0;
  for (const { s, at } of list) {
    const n = N.getNormalMatrix(M.fromArray(at)).elements;
    M.decompose(P, Q, S);
    let base = 0;
    s.levels.forEach((g, l) => {
      if (fresh(s, l)) {
        const { position: p, normal: q, color: c, uv: t } = g.attributes;
        base = o;
        for (let i = 0; i < p.count; i++, o++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = q.getX(i), b = q.getY(i), d = q.getZ(i);
          pos[o * 3] = at[0] * x + at[4] * y + at[8] * z + at[12];
          pos[o * 3 + 1] = at[1] * x + at[5] * y + at[9] * z + at[13];
          pos[o * 3 + 2] = at[2] * x + at[6] * y + at[10] * z + at[14];
          const nx = n[0] * a + n[3] * b + n[6] * d, ny = n[1] * a + n[4] * b + n[7] * d, nz = n[2] * a + n[5] * b + n[8] * d, k = 127 / (Math.hypot(nx, ny, nz) || 1);
          nor[o * 4] = nx * k; nor[o * 4 + 1] = ny * k; nor[o * 4 + 2] = nz * k;
          if (col) { col[o * 4] = c.getX(i) * 65535; col[o * 4 + 1] = c.getY(i) * 65535; col[o * 4 + 2] = c.getZ(i) * 65535; col[o * 4 + 3] = 65535; }
          if (turn) { turn[o * 4] = Q.x * 32767; turn[o * 4 + 1] = Q.y * 32767; turn[o * 4 + 2] = Q.z * 32767; turn[o * 4 + 3] = Q.w * 32767; } // for the relief picture, see stone.ts
          if (uv) { uv[o * 2] = t.getX(i); uv[o * 2 + 1] = t.getY(i); }
        }
      }
      const f = g.index!;
      for (let i = 0; i < f.count; i++) ix[to[l]++] = f.getX(i) + base;
    });
  }
  const g = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(ix, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (turn) g.setAttribute('turn', new THREE.BufferAttribute(turn, 4, true));
  return { g, levels: count.map((n, l): Level => [start[l], n, error[l]]) };
}
