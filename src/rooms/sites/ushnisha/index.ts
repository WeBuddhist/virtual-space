import * as THREE from 'three';
import type { Cushion, OfferingSpot, Site, SiteContext } from '../../types';
import { buildLand } from './land';
import { AREA, BASE, BOUNDS, BURNER_AT, KORA, ROW_XS, ROWS, SPAWN, YR } from './layout';
import { buildMandala } from './mandala';

// The Uṣṇīṣavijayā Puja of Siddhartha's Intent Taiwan (docs/rooms/ushnisha/reference.md): the
// puja's 壇城 in the land of the sadhana. What people do at the puja is done here too: sit
// before it, walk round it clockwise, and toss flowers to it. Origin at the 壇城's centre; its
// front faces −z, toward where visitors arrive.

export function ushnishaSite({ scene, rng, small }: SiteContext): Site {
  const area = small ? AREA : undefined;
  const mandala = buildMandala(rng);
  const land = buildLand(rng, area);
  scene.add(mandala.group, land.group);

  // eighteen red cushions in three rows before the front, as on the hall's floor
  const cushions: Cushion[] = [];
  const cushionGeo = new THREE.BoxGeometry(0.55, 0.09, 0.55);
  const red = new THREE.MeshStandardMaterial({ color: 0xa3202a, roughness: 0.85 });
  const focus = new THREE.Vector3(0, YR * 0.7, 0);
  for (const z of ROWS) {
    for (const x of ROW_XS) {
      const m = new THREE.Mesh(cushionGeo, red);
      m.position.set(x, 0.045, z);
      m.castShadow = m.receiveShadow = true;
      m.userData.cushion = cushions.length;
      scene.add(m);
      cushions.push({ index: cushions.length, position: new THREE.Vector3(x, 0, z), mesh: m, yaw: 0, focus });
    }
  }

  // flowers tossed to the front, coming to rest on its ledges
  const f = BASE.half;
  const shrines: OfferingSpot[] = [{
    stand: new THREE.Vector3(0, 0, -f - 1.0),
    yaw: 0,
    shower: new THREE.Vector3(0, 0, -f + 0.3),
    radius: 1.4,
    area: { x0: -f, x1: f, z0: -f - 0.8, z1: f },
    ledges: mandala.ledges,
    holder: mandala.holder,
  }];

  // clockwise round the 壇城, always on the walker's right
  const path: THREE.Vector3[] = [];
  const corners = [
    new THREE.Vector3(KORA, 0, -KORA), new THREE.Vector3(KORA, 0, KORA),
    new THREE.Vector3(-KORA, 0, KORA), new THREE.Vector3(-KORA, 0, -KORA),
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    const n = Math.max(1, Math.round(a.distanceTo(b) / 1.3));
    for (let j = 0; j < n; j++) path.push(a.clone().lerp(b, j / n));
  }

  // dev only: ?at=x,z,yawDegrees starts the visitor elsewhere (for screenshots)
  const at = import.meta.env.DEV ? new URLSearchParams(location.search).get('at')?.split(',').map(Number) : undefined;
  const spawn = at ? new THREE.Vector3(at[0], 0, at[1]) : new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
  const spawnYaw = at ? THREE.MathUtils.degToRad(at[2] ?? 0) : 0;

  return {
    floor: land.floor,
    cushions,
    colliders: [mandala.collider, ...land.colliders],
    burner: { object: land.burner, position: new THREE.Vector3(BURNER_AT.x, 0, BURNER_AT.z), stand: new THREE.Vector3(BURNER_AT.x, 0, BURNER_AT.z - 1.4) },
    spawn,
    spawnYaw,
    spawnPitch: 0.12,
    bounds: BOUNDS,
    area: AREA,
    groundHeight: () => 0,
    occluders: [mandala.group],
    cameraSolids: [{ ...mandala.collider, y1: YR + 0.6 }],
    shrines,
    kora: {
      path,
      // the land is open all round: the walk can be joined from anywhere
      inside: () => true,
      entrance: [],
    },
    landmarks: [
      { name: { en: 'Mandala', bo: 'དཀྱིལ་འཁོར།' }, at: new THREE.Vector3(0, 0, -f - 0.6) },
      { name: { en: 'Pool of amṛta', bo: 'བདུད་རྩིའི་རྫིང་།' }, at: new THREE.Vector3(-9, 0, 4) },
      { name: { en: 'Pool of amṛta', bo: 'བདུད་རྩིའི་རྫིང་།' }, at: new THREE.Vector3(9, 0, 4) },
      { name: { en: 'Wish-fulfilling trees', bo: 'དཔག་བསམ་ཤིང་།' }, at: new THREE.Vector3(12, 0, 13.5) },
    ],
    update(_dt, night, elapsed) {
      mandala.update(night, elapsed);
      land.update(night, elapsed);
    },
  };
}
