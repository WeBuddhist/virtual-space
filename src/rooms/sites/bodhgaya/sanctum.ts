import * as THREE from 'three';
import { photo } from '../../../kit/textures';

// The inside of the Mahabodhi sanctum and the passage that leads to it: "a dark hall with
// the gold Buddha lit up". Plain plaster walls darkened by lamp smoke, a stone dado, a
// corbelled ceiling that disappears into shadow.
//
// Dark is not the same as blank. Flat near-black walls read as a hole in the world, so the
// lamp light is painted into the plaster: warm and readable near the candles and the floor,
// fading to soot under the ceiling. The walls are unlit by the scene's lights altogether:
// a windowless room looks the same at noon and at midnight, and when you stand inside it
// the walls fill the screen, so the cheapest material is also the right one.
//
// The shell is a closed box set a hand's width inside the masonry, and the passage and the
// porch have their own lining a little inside their walls, so nothing of the tower's
// structure shows through at the corners or lies in front of the plaster.

const TEX = '/textures/bodhgaya/';

export interface SanctumPlan {
  /** west wall (behind the image) and east wall (with the door) */
  x0: number; x1: number;
  halfW: number; ceiling: number;
  /** half-width and height of the doorway in the east wall */
  door: number; doorH: number;
}

/** the porch outside the outer door: how far it runs east, and its clear width and height */
export interface PorchPlan { x1: number; halfW: number; height: number }

/** how far the lining stands inside the nominal walls */
export const LINING_INSET = 0.1;
/** side of one plaster tile, metres */
const TILE = 4;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** texture coordinates from position, so the plaster's grain is the same size on every piece */
function worldUV(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
    else if (ax > az) uv.setXY(i, p.getZ(i) / TILE, p.getY(i) / TILE);
    else uv.setXY(i, p.getX(i) / TILE, p.getY(i) / TILE);
  }
}

/**
 * The light a point on the wall receives, 0..~1.6: soot thickens with height, the candle
 * row glows on what is near it, and daylight reaches a little way in from the door.
 */
export function sanctumLight(p: THREE.Vector3, plan: SanctumPlan, doorX: number, porchX = doorX) {
  const soot = 1 - 0.86 * smooth(1.0, plan.ceiling - 0.6, p.y);
  const lamp = new THREE.Vector3(plan.x0 + 2.4, 1.0, 0);
  const d2 = p.distanceToSquared(lamp);
  const glow = 1.25 * Math.exp(-d2 / (2 * 2.4 * 2.4));
  // the passage brightens toward the open door, and the porch beyond it stands in daylight
  const day = p.x > plan.x1
    ? (0.55 * smooth(plan.x1, doorX, p.x) + 0.45 * smooth(doorX, porchX + 1e-6, p.x)) * (1 - 0.5 * smooth(1.5, plan.doorH, p.y))
    : 0;
  return { soot, glow, day };
}

function bake(geo: THREE.BufferGeometry, plan: SanctumPlan, doorX: number, porchX: number) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const { soot, glow, day } = sanctumLight(v.fromBufferAttribute(p, i), plan, doorX, porchX);
    // candle light is warm; daylight is neutral
    c[i * 3] = soot * (0.42 + glow) + day;
    c[i * 3 + 1] = soot * (0.42 + glow * 0.84) + day;
    c[i * 3 + 2] = soot * (0.42 + glow * 0.66) + day * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

export function buildSanctumInterior(plan: SanctumPlan, doorX: number, porch?: PorchPlan) {
  const group = new THREE.Group();
  const porchX = porch?.x1 ?? doorX;
  const plaster = new THREE.MeshBasicMaterial({ color: 0x716a63, vertexColors: true });
  photo(plaster, TEX + 'stucco.jpg', { repeat: [1, 1], mirror: true, keepColor: true });
  // the dado, door frame and corbels: the same surface, a shade lighter, as dressed stone
  const stone = new THREE.MeshBasicMaterial({ color: 0x8a8279, vertexColors: true });
  photo(stone, TEX + 'stucco.jpg', { repeat: [1, 1], mirror: true, keepColor: true });

  const finish = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    worldUV(geo);
    bake(geo, plan, doorX, porchX);
    const m = new THREE.Mesh(geo, mat);
    group.add(m);
    return m;
  };
  /** a wall panel facing along `face`, its centre at (x, y, z) */
  const panel = (w: number, h: number, x: number, y: number, z: number, face: 'x+' | 'x-' | 'z+' | 'z-' | 'y-') => {
    const geo = new THREE.PlaneGeometry(w, h, Math.max(1, Math.ceil(w / 0.3)), Math.max(1, Math.ceil(h / 0.3)));
    if (face === 'x+') geo.rotateY(Math.PI / 2);
    if (face === 'x-') geo.rotateY(-Math.PI / 2);
    if (face === 'z-') geo.rotateY(Math.PI);
    if (face === 'y-') geo.rotateX(Math.PI / 2);
    geo.translate(x, y, z);
    return finish(geo, plaster);
  };
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material = stone) => {
    const seg = (a: number) => Math.max(1, Math.ceil(Math.abs(a) / 0.4));
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, seg(x1 - x0), seg(y1 - y0), seg(z1 - z0));
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return finish(geo, mat);
  };

  const e = LINING_INSET;
  const W = plan.x0 + e, E = plan.x1 - e, N = -plan.halfW + e, S = plan.halfW - e, H = plan.ceiling - e;
  const cx = (W + E) / 2;

  // ---- the sanctum: four walls that meet at the corners, and the ceiling ---------------
  panel(S - N, H, W, H / 2, 0, 'x+'); // west, behind the image
  panel(E - W, H, cx, H / 2, N, 'z+'); // north
  panel(E - W, H, cx, H / 2, S, 'z-'); // south
  panel(E - W, S - N, cx, H, 0, 'y-'); // ceiling
  // east wall round the doorway: two jambs and the panel over the lintel
  const jamb = S - plan.door;
  panel(jamb, H, E, H / 2, -(plan.door + jamb / 2), 'x-');
  panel(jamb, H, E, H / 2, plan.door + jamb / 2, 'x-');
  panel(plan.door * 2, H - plan.doorH, E, (H + plan.doorH) / 2, 0, 'x-');

  // a stone dado with a moulded top, along the side walls and either side of the door
  const DADO = 1.05, D = 0.07;
  for (const [z0, z1] of [[N, N + D], [S - D, S]] as const) {
    block(W, E, 0, DADO, z0, z1);
    block(W, E, DADO, DADO + 0.07, z0 === N ? N : S - D - 0.035, z0 === N ? N + D + 0.035 : S);
  }
  for (const s of [-1, 1]) {
    const a = s * plan.door + s * 0.16, b = s * S;
    block(E - D, E, 0, DADO, Math.min(a, b), Math.max(a, b));
  }
  // the door's stone architrave, seen from inside
  for (const s of [-1, 1]) block(E - 0.09, E, 0, plan.doorH + 0.16, s * plan.door, s * (plan.door + 0.16));
  block(E - 0.09, E, plan.doorH, plan.doorH + 0.16, -plan.door, plan.door);
  // corbels stepping in toward the ceiling: the vault that disappears into shadow
  for (let i = 0; i < 3; i++) {
    const y = H - 1.35 + i * 0.45, out = 0.12 * (i + 1);
    block(W, E, y, y + 0.45, N, N + out);
    block(W, E, y, y + 0.45, S - out, S);
    block(E - out, E, y, y + 0.45, N + out, S - out);
  }

  // ---- the passage from the door to the sanctum ---------------------------------------
  // the masonry either side and above, then a lining 4 cm inside it: walls and a soffit
  const d = plan.door, g = 0.04;
  block(plan.x1, doorX, 0, plan.ceiling, -plan.halfW, -d, plaster);
  block(plan.x1, doorX, 0, plan.ceiling, d, plan.halfW, plaster);
  block(plan.x1, doorX, plan.doorH, plan.ceiling, -d, d, plaster);
  const len = doorX - E, mid = (doorX + E) / 2, top = plan.doorH - g;
  panel(len, top, mid, top / 2, -d + g, 'z+');
  panel(len, top, mid, top / 2, d - g, 'z-');
  panel(len, (d - g) * 2, mid, top, 0, 'y-');

  // ---- the porch outside the door: the same lining, in daylight ------------------------
  if (porch) {
    const w = porch.halfW - g, h = porch.height - g, plen = porch.x1 - doorX, pmid = (porch.x1 + doorX) / 2;
    panel(plen, h, pmid, h / 2, -w, 'z+');
    panel(plen, h, pmid, h / 2, w, 'z-');
    panel(plen, w * 2, pmid, h, 0, 'y-');
  }
  return group;
}
