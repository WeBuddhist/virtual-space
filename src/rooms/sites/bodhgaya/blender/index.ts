import { greatBuddha } from './image';
import { losses } from '../which';
import { recover } from './recover';
import * as THREE from 'three';
import type { Box2, Cushion, OfferingSpot, Site, SiteContext } from '../../../types';
import { buildPilgrims } from '../pilgrims';
import { lampGlow } from './night';
import { Shade } from './shade';
import { geometries, packWith, picture, sharpen, stone, type StoneOptions } from './stone';
import { groundAt } from './ground';
import { LOOKS } from './looks';
import { blocks, detail, spare } from './detail';
import { core } from './core';
import { plant, wind } from './trees';
import { backdrop } from './backdrop';
import { stupas } from './stupas';
import { life } from './life';

// Mahabodhi Temple at its real size, made from the Blender model (blender/bodhgaya). Origin at
// the centre of the main tower, on the marble floor; +x east, +z south, metres. The parts are
// made by blender/bodhgaya/web and served from public/models/mahabodhi.
// The earlier site (../index.ts) stays for devices this one is too much for (../which.ts).

const W = -Math.PI / 2, N = Math.PI, S = 0, HALF = Math.PI;
/** where a part stands besides its own place: turned about the upright line through (x, z), then moved */
type Copy = { turn?: number; x?: number; z?: number; to?: [number, number] };
interface Part extends StoneOptions { copies?: Copy[]; shadow?: boolean; walk?: boolean; late?: boolean; /** walked past at arm's length: phones get the fine shapes and the sharp colours too, after the rest */ fine?: boolean }

const CORNER = { x: 12.4, z: 9.3 };
const corners: [number, number][] = [[12.4, 9.3], [12.4, -9.3], [-10.6, 9.3], [-10.6, -9.3]];
const PARTS: Record<string, Part> = {
  // two sides of the tower were made; each serves its opposite too
  tower_s: { copies: [{}, { turn: HALF }, { turn: W }] },
  tower_e: {},
  corner_s: { copies: corners.flatMap((to) => [{ ...CORNER, to }, { ...CORNER, to, turn: HALF }]) },
  corner_e: { copies: corners.flatMap((to) => [{ ...CORNER, to }, { ...CORNER, to, turn: HALF }]) },
  front_e: {}, front_s: {}, front_n: {},
  rail_ei: {}, rail_eo: {},
  court_e: { walk: true, marble: true, shadow: false, roughness: 0.62, tint: 0.43 },
  garden: { shadow: false },
  'approach-0': { rough: 0.6 }, 'approach-1': { rough: 0.6 }, 'approach-2': { rough: 0.6 }, 'approach-3': { rough: 0.6 },
  torana: {},
  sanctum: { flood: 0, metal: true, rough: 0.2 },
  guards: { metal: true, rough: 0.4 },
  spire: { roughness: 0.34, metal: true },
  // out of sight from where visitors arrive: these come after the rest
  terrace_s: { late: true, fine: true }, terrace_n: { late: true, fine: true }, terrace_w: { late: true, fine: true },
  rail_ni: { late: true }, rail_no: { late: true }, rail_si: { late: true }, rail_so: { late: true }, rail_wi: { late: true }, rail_wo: { late: true },
  court_w: { walk: true, marble: true, shadow: false, roughness: 0.62, tint: 0.43, late: true },
  bodhi: { late: true }, bodhibase: { late: true }, walk: { metal: true, late: true },
};

const RAIL: Box2 = { x0: -31.5, x1: 26.6, z0: -18.6, z1: 18.6 };
const BOUNDS: Box2 = { x0: -30.6, x1: 71, z0: -17.8, z1: 17.8 };
/** where visitors can go: the court inside the railing, and the way in from the east */
const WAYS: Box2[] = [RAIL, { x0: 26, x1: 71, z0: -3.3, z1: 3.6 }];
const LOOP = [new THREE.Vector3(19.9, 0, -16.45), new THREE.Vector3(19.9, 0, 16.1), new THREE.Vector3(-27.3, 0, 16.1), new THREE.Vector3(-27.3, 0, -16.45)];
const BODHI = new THREE.Vector3(-20.8, 0, 1.6), THRONE = new THREE.Vector3(-16.3, 0, 1.5);
const IMAGE_FACE = new THREE.Vector3(0.7, 3.1, 0);

const TREE_MATS: [number, number][] = [[-22.4, -7.2], [-18.9, -7.2], [-15.6, -7.2], [-22.6, 10.6], [-18.9, 10.6], [-15.4, 10.9]];
const BOARDS = Array.from({ length: 9 }, (_, i): [number, number] => [-9 + i * 2, 17]);
const MATS = [...TREE_MATS, ...BOARDS];

const box = (x0: number, x1: number, z0: number, z1: number): Box2 => ({ x0, x1, z0, z1 });
/** posts a camera must not back into */
const TALL: Box2[] = [box(50.45, 51.05, 0.15, 0.75), box(51.8, 52.85, -0.15, 0.9), box(44.2, 45.8, -3.8, -1.85), box(44.2, 45.8, 1.95, 3.8), box(38, 38.9, -2.25, -1.2), box(38, 38.9, 1.35, 2.25)];
/** the stone railing round the court: the camera may look over it, not from inside it */
const RAILS = [box(26.1, 26.9, -18.8, -1.8), box(26.1, 26.9, 1.35, 18.8), box(-31.7, 26.9, -18.8, -17.9), box(-31.7, 26.9, 18.1, 18.9), box(-31.8, -30.7, -18.8, 18.8)].map((b) => ({ ...b, y1: 2.4 }));
/** on the path of those who walk round the temple */
const onLoop = (x: number, z: number) => LOOP.some((a, i) => { const b = LOOP[(i + 1) % 4], t = THREE.MathUtils.clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / a.distanceToSquared(b), 0, 1); return Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z) < 0.85; });

/** walls visitors cannot walk through; the passage in the middle leads to the sanctum */
const WALLS: Box2[] = [
  box(-13.7, 2.25, -12.6, 12.75), // the plinth behind the image
  box(2.25, 8.3, -12.6, -2.25), box(2.25, 8.3, 2.25, 12.75), // beside the sanctum
  box(8.3, 9.7, -12.6, -0.85), box(8.3, 9.7, 0.85, 12.75), // its door
  box(9.7, 14, -12.6, -1.85), box(9.7, 14, 1.85, 12.75), // the passage
  box(14, 15.7, -12.6, -0.8), box(14, 15.7, 0.8, 12.75), // the outer door
  box(15.3, 18.65, -5.25, -2.4), box(15.3, 18.65, 2.4, 5.25), // the porch
  box(-23.3, -13.7, -4.3, 7.5), // the Bodhi tree's railing
  box(-10.75, 8.9, -15.6, -12.5), // the Jewel Walk and its lotus stands
  box(25.2, 27.1, -18.6, -1.8), box(26.25, 27.1, 1.35, 18.6), // the east side of the railing, with its bench
  box(27.1, 72, -18.6, -3.3), box(27.1, 72, 3.45, 18.6), // beside the approach
];
/** what else stands on the floor (found by scanning the model, see web/solids.js beside the Blender file) */
const THINGS: Box2[] = [
  box(18.2, 18.55, -2.4, -1.8), box(18.2, 18.5, -1.35, -0.75), box(18.2, 18.5, 0.85, 1.35), box(18.2, 18.55, 1.8, 2.4), // the porch's pillars
  box(20.6, 26.25, 3.4, 12.2), // the small shrine south of the way in
  box(-22.15, -19.45, 7.5, 8.55), box(-17.5, -15.1, 7.5, 9.3), box(-19.9, -15.1, -5.3, -4.3), box(-17.8, -15.1, -6, -5.3), // altars round the Bodhi tree
  box(9.65, 10.25, -14.1, -13.35), // the sign of the Jewel Walk
  box(31.25, 47, -3.3, -2.7), box(45.95, 46.85, -2.85, -1.8), box(42.3, 47.3, 2.7, 3.5), box(46.2, 47.3, 1.95, 3.5), // planters and gate posts
  box(38, 38.9, -2.25, -1.2), box(38, 38.9, 1.35, 2.25), // the gateway
  box(51.8, 52.85, -0.15, 0.9), box(50.45, 51.05, 0.15, 0.75), box(56.6, 62.45, -1.05, -0.9), box(56.6, 62.45, 1.2, 1.35), // the old pillar, handrails
  box(-21.7, -21.25, -9.15, -8.7), box(-30.1, -29.65, 2.7, 3.15), box(-29.95, -29.5, 8.4, 8.85), box(-21.1, -20.65, 10.05, 10.5), box(-29.95, -29.5, -5.95, -5.5), // lamps
];

export function blenderSite({ scene, rng, small, renderer }: SiteContext): Site {
  if (renderer) recover(renderer);
  packWith(renderer);
  if (small) spare(2.4);
  const root = new THREE.Group();
  root.name = 'mahabodhi';
  root.userData.noMerge = true;
  scene.add(root);
  const floor: THREE.Object3D[] = [];
  // the floor visitors click to walk on answers at once, before the pictures are in
  const pick = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  pick.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, -0.02, 0);
  root.add(pick);
  floor.push(pick);

  root.add(core(corners));
  const glow = lampGlow(root);

  const t0 = performance.now(), shade = new Shade();
  const add = async (file: string, p: Part) => {
    const lite = small && !p.fine ? '-s' : '';
    const [geos, map, nor, metal] = await Promise.all([
      geometries(file + lite), picture(`${file}-c`, true, p.fine && !losses() ? 'at once' : !small), picture(`${file}-n`, false, !small),
      p.metal ? picture(`${file}-m`, false, !small) : undefined,
    ]);
    const mat = stone(map, nor, { ...p, look: LOOKS[file] }, metal);
    for (const geo of geos) for (const { g, levels } of blocks(geo)) for (const c of p.copies ?? [{}]) {
      const m = new THREE.Mesh(g, mat);
      // about the line through (x, z): out, turn, back (or on to where the copy stands)
      const x = c.x ?? 0, z = c.z ?? 0, [tx, tz] = c.to ?? [x, z], turn = c.turn ?? 0;
      m.rotation.y = turn;
      m.position.set(-x, 0, -z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(new THREE.Vector3(tx, 0, tz));
      m.castShadow = p.shadow !== false;
      m.receiveShadow = true;
      m.name = file;
      detail(m, levels);
      shade.add(m, levels);
      root.add(m);
    }
  };
  // how much of what the first view needs is in, for the line on the loading screen
  let arrived = 0, awaited = 0;
  const count = <T>(p: Promise<T>) => { awaited++; void p.finally(() => { arrived++; }).catch(() => undefined); return p; };
  const load = async (late: boolean) => {
    const res = await Promise.allSettled(Object.entries(PARTS).filter(([, p]) => !!p.late === late).map(([f, p]) => (late ? add(f, p) : count(add(f, p)))));
    const bad = res.filter((r) => r.status === 'rejected').length;
    console.info(`mahabodhi: ${late ? 'far side' : 'temple'} in ${(performance.now() - t0).toFixed(0)}ms${bad ? `, ${bad} parts missing` : ''}`);
  };
  let dusk: { value: number } | undefined;
  // the stupas add themselves to the walls once their places are known
  const colliders = [...WALLS, ...THINGS];
  const people = () => life(root, small, WAYS, (x, z) => !MATS.some(([a, b]) => Math.hypot(a - x, b - z) < 1.1) && !onLoop(x, z), shade, colliders).catch((e) => console.warn('mahabodhi: life', e));
  const image = greatBuddha(scene, root);
  const settled = Promise.all([
    load(false),
    count(image.seen).catch((e) => console.warn('mahabodhi: image', e)),
    count(stupas(root, small, colliders, BOUNDS, WAYS, shade)).catch((e) => console.warn('mahabodhi: stupas', e)),
    count(plant(root, WAYS, small, shade)).catch((e) => console.warn('mahabodhi: trees', e)),
    count(backdrop(root, small)).then((n) => { dusk = n; }, (e) => console.warn('mahabodhi: backdrop', e)),
  ]);
  // the image itself first, for it is what visitors come for; then what is out of sight from the gate
  void settled.then(() => image.nearBy()).then(() => Promise.all([load(true), people()])).then(() => shade.build(root)).then(() => sharpen());

  // ---- seats: three mats before the image, six by the Bodhi tree, nine prostration boards ----
  const cushions: Cushion[] = [];
  const matGeo = new THREE.BoxGeometry(0.7, 0.04, 0.9);
  const mats = {
    shrine: new THREE.MeshStandardMaterial({ color: 0x8c2a22, roughness: 1 }),
    tree: new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 1 }),
    board: new THREE.MeshStandardMaterial({ color: 0x7a1f2b, roughness: 1 }),
  };
  const seat = (x: number, z: number, yaw: number, kind: keyof typeof mats, focus?: THREE.Vector3) => {
    const p = new THREE.Vector3(x, groundAt(x, z), z);
    const m = new THREE.Mesh(matGeo, mats[kind]);
    m.position.set(x, p.y + 0.02, z);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    m.userData.cushion = cushions.length;
    scene.add(m);
    cushions.push({ index: cushions.length, position: p, mesh: m, yaw, focus });
  };
  for (const z of [-1.2, 0, 1.2]) seat(5.4, z, Math.atan2(IMAGE_FACE.x - 5.4, -z), 'shrine', IMAGE_FACE);
  const trunk = BODHI.clone().setY(2.6);
  for (const [x, z] of TREE_MATS) seat(x, z, z < 0 ? S : N, 'tree', trunk);
  for (const [x, z] of BOARDS) seat(x, z, N, 'board');

  const shrines: OfferingSpot[] = [
    {
      stand: new THREE.Vector3(3.2, groundAt(3.2, 0), 0), yaw: W,
      shower: new THREE.Vector3(2, 0, 0), radius: 1.5,
      area: { x0: 1.2, x1: 3.4, z0: -1.7, z1: 1.7 },
      ledges: [{ x0: 1.75, x1: 2.2, z0: -1.75, z1: 1.75, y: 1.06 }],
      holder: new THREE.Vector3(2, 1.06, 1.5),
    },
    {
      stand: new THREE.Vector3(THRONE.x, 0, 9.9), yaw: N,
      shower: new THREE.Vector3(THRONE.x, 0, 8.1), radius: 1.1,
      area: { x0: THRONE.x - 1.2, x1: THRONE.x + 1.2, z0: 7.6, z1: 8.6 },
      holder: new THREE.Vector3(THRONE.x + 1.5, 0.12, 7.9),
    },
  ];

  // ---- incense burner on the court, south of the way in ----
  const burner = new THREE.Group();
  const bronze = new THREE.MeshStandardMaterial({ color: 0x5b4a33, roughness: 0.55, metalness: 0.6 });
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.34, 0.42, 24), bronze);
  bowl.position.y = 0.55;
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0xb9ab93, roughness: 1 }));
  sand.position.y = 0.76;
  burner.add(bowl, sand);
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), bronze);
    leg.position.set(Math.cos((i * 2 * Math.PI) / 3) * 0.26, 0.2, Math.sin((i * 2 * Math.PI) / 3) * 0.26);
    burner.add(leg);
  }
  burner.traverse((o) => { o.userData.burner = true; o.castShadow = o.receiveShadow = true; });
  const BURNER = new THREE.Vector3(23.4, 0, -5.2);
  burner.position.copy(BURNER);
  scene.add(burner);

  // ---- light inside: the lamp before the image, the tube over the door ----
  const lamps = [
    { at: [3.3, 4.6, 0.6], color: 0xffbf72, power: 26, reach: 9 },
    { at: [11.6, 4.3, 0], color: 0xffc98a, power: 9, reach: 7 },
    { at: [16.3, 4.4, 0], color: 0xffd9a8, power: 7, reach: 6 },
  ].map(({ at, color, power, reach }) => {
    const l = new THREE.PointLight(color, power, reach, 1.7);
    l.position.set(at[0], at[1], at[2]);
    root.add(l);
    return l;
  });

  // what hides a visitor's name from another: plain blocks, for the stone itself takes 30 ms to ask
  const screens = new THREE.Group();
  screens.visible = false;
  for (const [b, top] of [...WALLS.slice(0, 11).map((w) => [w, 6.2] as const), [box(-5.8, 13.8, -5.8, 5.8), 14] as const, [box(20.6, 26.25, 3.4, 12.2), 4.2] as const, [box(27.6, 41, -12, -4.4), 4] as const, [box(27.6, 41, 4.4, 12), 4] as const]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, top, b.z1 - b.z0));
    m.position.set((b.x0 + b.x1) / 2, top / 2, (b.z0 + b.z1) / 2);
    screens.add(m);
  }
  root.add(screens);

  const pilgrims = buildPilgrims(scene, rng, undefined, { loop: LOOP, stop: { at: new THREE.Vector3(-27.3, 0, 1.5), face: Math.PI / 2 }, sitters: false });

  // The shared sun is set for a hall 30 m across. This temple is 55 m tall, so the sun stands
  // farther off and its shadow picture covers the whole court, following the visitor's side.
  let sun: THREE.DirectionalLight | undefined, fill: THREE.HemisphereLight | undefined;
  const NOON = new THREE.Color(0xffe6c2);
  const fitSun = (day: number) => {
    sun ??= scene.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight | undefined;
    fill ??= scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight | undefined;
    if (!sun || !fill) return;
    fill.intensity *= 1 - day * 0.38; // deep shade under the cornices, as in the model
    const cam = sun.shadow.camera;
    if (cam.far !== 420) {
      Object.assign(cam, { left: -62, right: 62, top: 62, bottom: -46, near: 20, far: 420 });
      cam.updateProjectionMatrix();
      if (!small) { sun.shadow.mapSize.set(4096, 4096); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      sun.shadow.normalBias = 0.05;
      sun.shadow.bias = -0.0006;
      sun.target.position.set(14, 8, 0);
      sun.target.updateMatrixWorld();
    }
    // the shared sky turns the other way round; here +x is east, where the morning sun stands
    sun.position.x *= -1;
    sun.position.y *= 0.8; // a winter sun: December is when most pilgrims come
    const high = sun.position.y / sun.position.length();
    sun.position.multiplyScalar(5).add(sun.target.position);
    if (day > 0.5) sun.color.setHex(0xffb878).lerp(NOON, THREE.MathUtils.smoothstep(high, 0.15, 0.7));
    sun.intensity *= 1 + day * 0.9;
  };

  return {
    floor, cushions,
    colliders,
    burner: { object: burner, position: BURNER.clone(), stand: BURNER.clone().add(new THREE.Vector3(0, 0, -1.4)) },
    spawn: new THREE.Vector3(44.2, 0, -0.5), spawnYaw: W, spawnPitch: 0.06,
    bounds: BOUNDS,
    groundHeight: groundAt,
    occluders: [screens],
    cameraSolids: [
      ...WALLS.slice(0, 11),
      ...RAILS,
      ...TALL, box(20.6, 26.25, 3.4, 12.2), box(27.6, 41, -12, -4.4), box(27.6, 41, 4.4, 12), // posts, and the shrines beside the way in
      { x0: 2.25, x1: 8.3, z0: -2.25, z1: 2.25, y0: 5.2 }, { x0: 8.3, x1: 14.3, z0: -1.9, z1: 1.9, y0: 3.7 }, { x0: 14, x1: 18, z0: -2.4, z1: 2.4, y0: 4.8 },
    ],
    // on the marble before the gateway, clear of the flowers
    board: { at: new THREE.Vector3(40.7, 0, -2.2), yaw: 1.2 },
    kora: {
      path: LOOP.map((p) => p.clone()),
      inside: (p) => p.x > RAIL.x0 && p.x < RAIL.x1 && p.z > RAIL.z0 && p.z < RAIL.z1,
      entrance: [new THREE.Vector3(RAIL.x1 + 1.6, 0, 0), new THREE.Vector3(RAIL.x1 - 1.6, 0, 0)],
    },
    shrines,
    landmarks: [
      { name: { en: 'Mahabodhi Temple', bo: 'བྱང་ཆུབ་ཆེན་པོའི་མཆོད་རྟེན།' }, at: new THREE.Vector3(0, 0, 8.4) },
      { name: { en: 'Bodhi tree', bo: 'བྱང་ཆུབ་ཤིང་།' }, at: BODHI.clone() },
      { name: { en: 'Vajrasana', bo: 'རྡོ་རྗེ་གདན།' }, at: THRONE.clone().setZ(4) },
      { name: { en: 'Jewel Walk', bo: 'རིན་ཆེན་འཆག་ས།' }, at: new THREE.Vector3(0, 0, -13.2) },
      { name: { en: 'Prostration boards', bo: 'ཕྱག་ཁྲི།' }, at: new THREE.Vector3(-1, 0, 15.8) },
    ],
    settled,
    // on a slow line, a longer wait is better than a temple with its front missing
    patience: 60000,
    progress: () => (awaited ? arrived / awaited : 0),
    keepUnmerged: (o) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true; return false; },
    update(dt, night, elapsed) {
      pilgrims.update(dt);
      glow(night);
      lamps.forEach((l, i) => { l.intensity = [26, 9, 7][i] * (0.75 + night * 0.25); });
      wind.value = elapsed;
      if (dusk) dusk.value = night;
      fitSun(1 - night);
    },
  };
}
