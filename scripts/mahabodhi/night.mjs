// Adds up the evening lamps of the Mahabodhi Temple into public/models/mahabodhi/night.bin (gzip):
// four planes over the cells of a block of air, the direction the light comes from (x, y, z, scaled by how
// much of it comes from there) and its strength on a square-root scale. night.ts reads it.
//   node scripts/mahabodhi/night.mjs
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';


const POSTS = [
  [52.25, 8.25, 5.4, 1.3], [53.6, 8.21, -6.6, 1.3], [42.3, 4.82, 4.02, 1], [41.8, 4.82, -3.55, 1], [33.5, 4.82, -3.75, 1], [53, 5.17, 12, 1], [33.2, 5.17, 20.5, 1],
  [26.6, 5.17, 30.5, 1], [33.6, 5.17, 38, 1], [33.6, 5.17, 50, 1], [33.4, 5.02, -24, 1], [33.4, 5.12, -40, 1], [70.4, 9.72, 6, 1], [70.4, 9.72, -5.8, 1], [-2.57, 3.8, 33.2, 0.6],
];

function lampList() {
  const out = [];
  const spot = (at, to, power, deg = 70) => {
    const d = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]);
    out.push({ at, power, half: Math.cos((deg * Math.PI) / 360), aim: [(to[0] - at[0]) / d, (to[1] - at[1]) / d, (to[2] - at[2]) / d] });
  };
  for (const s of [-1, 1]) {
    spot([0, 6.5, 27 * s], [0, 24, 0], 34000);
    spot([-8, 3.2, 24 * s], [-4, 9, 8 * s], 7000, 95);
    spot([11, 3.2, 24 * s], [9, 9, 8 * s], 7000, 95);
    spot([34, 6.2, 11 * s], [3, 25, 0], 30000);
    spot([27, 4, 9 * s], [14, 6.5, 3 * s], 3000, 95);
    spot([-27, 9, 12 * s], [-4, 26, 0], 20000);
    for (const x of [9.8, -9.8]) spot([x * 1.02, 7.4, 12.2 * s], [x, 14, 9 * s], 1000, 80);
  }
  spot([-24, 1.2, 13], [-17, 9, 0], 5200, 100);
  for (const [x, y, z, k] of POSTS) out.push({ at: [x, y - 0.32, z], power: 260 * k });
  const small = (x, z) => out.push({ at: [x, 4.6, z], power: 130 });
  for (const x of [-22, -13, -4, 5, 14]) for (const s of [-1, 1]) small(x, s * 15.4);
  for (const [x, z] of [[-27, -9], [-27, 9], [21, -9], [21, 9]]) small(x, z);
  for (const x of [-40, -20, 0, 20]) for (const s of [-1, 1]) small(x, s * 36);
  return out;
}

/** what stands in the light's way: the plinth, the tower in three steps, its porch, the corner towers */
const SOLID = [
  [-13.2, 13.9, 0, 6.2, -12, 12], [-5.8, 5.8, 6.2, 14, -5.8, 5.8], [-4.8, 4.8, 14, 27, -4.8, 4.8], [-3.2, 3.2, 27, 46, -3.2, 3.2], [5.8, 13.8, 6.2, 11.2, -4.6, 4.6],
  ...[-1, 1].flatMap((a) => [-1, 1].map((b) => [0.9 + a * 11.5 - 1.3, 0.9 + a * 11.5 + 1.3, 6.2, 14, b * 9.3 - 1.3, b * 9.3 + 1.3])),
];

function blocked(p, q) {
  for (const [x0, x1, y0, y1, z0, z1] of SOLID) {
    // a point inside a solid stands for the wall around it: that solid does not shade it
    if (p[0] > x0 - 0.9 && p[0] < x1 + 0.9 && p[1] > y0 && p[1] < y1 + 0.5 && p[2] > z0 - 0.9 && p[2] < z1 + 0.9) continue;
    let a = 0, b = 1;
    const cut = (o, d, lo, hi) => {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) b = -1; return; }
      const s = (lo - o) / d, e = (hi - o) / d;
      a = Math.max(a, Math.min(s, e));
      b = Math.min(b, Math.max(s, e));
    };
    cut(p[0], q[0] - p[0], x0, x1); cut(p[1], q[1] - p[1], y0, y1); cut(p[2], q[2] - p[2], z0, z1);
    if (a < b) return true;
  }
  return false;
}

// the same numbers as in night.ts
const X0 = -58, X1 = 82, Z0 = -56, Z1 = 56, TOP = 58, NX = 94, NZ = 76, NY = 22, MOST = 24;
const all = lampList(), data = new Uint8Array(NX * NZ * NY * 4);
let peak = 0;
for (let ky = 0; ky < NY; ky++) for (let kz = 0; kz < NZ; kz++) for (let kx = 0; kx < NX; kx++) {
  const p = [X0 + ((kx + 0.5) / NX) * (X1 - X0), Math.max(0.15, TOP * ((ky + 0.5) / NY) ** 2), Z0 + ((kz + 0.5) / NZ) * (Z1 - Z0)];
  let ex = 0, ey = 0, ez = 0, e = 0;
  for (const l of all) {
    const dx = l.at[0] - p[0], dy = l.at[1] - p[1], dz = l.at[2] - p[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1;
    let w = l.power / (39.5 * Math.max(d2, 1.6));
    if (l.aim) {
      const c = -(dx * l.aim[0] + dy * l.aim[1] + dz * l.aim[2]) / d, t = Math.min(1, Math.max(0, (c - l.half) / ((1 - l.half) * 0.8)));
      w *= t * t * (3 - 2 * t);
    }
    if (w < 0.002 || blocked(p, l.at)) continue;
    ex += (w * dx) / d; ey += (w * dy) / d; ez += (w * dz) / d; e += w;
  }
  peak = Math.max(peak, e);
  const o = (ky * NZ * NX + kz * NX + kx) * 4, s = Math.round(255 * Math.sqrt(Math.min(1, e / MOST)));
  data.set(s ? [ex, ey, ez].map((v) => Math.round(127.5 + (127.5 * v) / e)).concat(s) : [128, 128, 128, 0], o);
}
// one plane after the other, each value as the step from its neighbour to the west: packs to half the size
const n = NX * NZ * NY, planes = new Uint8Array(n * 4);
for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) planes[k * n + i] = data[i * 4 + k] - (i ? data[(i - 1) * 4 + k] : 0);
const out = gzipSync(planes, { level: 9 });
writeFileSync(new URL('../../public/models/mahabodhi/night.bin', import.meta.url), out);
console.log(`peak ${peak.toFixed(1)}, ${(out.length / 1024).toFixed(0)} KB`);
