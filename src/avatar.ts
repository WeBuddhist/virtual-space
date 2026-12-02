import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BowStyle } from './rooms/types';
import type { DressId, Who } from '../shared/looks';
import { APRON_STRIPES, PARTS, dressFor, type Colour, type Dress, type Part } from './dress';

// A skinned child-sized avatar built in code: one smooth body on a 17-bone skeleton,
// animated by eased keyframe clips (an AnimationMixer with crossfades) plus a small
// procedural layer (breathing, head turn). Faces +z; its own left is +x. A shaven monk by
// default; a man or a woman otherwise, in any of the dresses in dress.ts.

export type Pose = 'idle' | 'walk' | 'run' | 'crouch' | 'crouchWalk' | 'jump' | 'kneel' | 'beads' | 'palms' | 'bow';
/** the poses the avatar steps in: walking, running (Shift) and walking crouched (C) */
export const STEPPING: ReadonlySet<Pose> = new Set<Pose>(['walk', 'run', 'crouchWalk']);

/** appearance: who and what they wear (the dress panel edits these), and their skin */
export interface Look {
  who?: Who;
  dress?: DressId;
  skin: number;
  /** the robe's colour over the dress's own, for residents and pilgrims in their tradition's colours */
  robe?: number;
  /** the shirt's colour over the dress's own */
  shirt?: number;
}
export const DEFAULT_LOOK: Look = { who: 'monk', dress: 'tibetan', skin: 0xd8a47c };
export { PARTS };

export type BoneName =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'shoulderL' | 'upperArmL' | 'foreArmL' | 'handL'
  | 'shoulderR' | 'upperArmR' | 'foreArmR' | 'handR'
  | 'thighL' | 'shinL' | 'footL' | 'thighR' | 'shinR' | 'footR';

// bind pose: offsets from the parent bone, metres
export const RIG: [BoneName, BoneName | null, [number, number, number]][] = [
  ['hips', null, [0, 0.46, 0]],
  ['spine', 'hips', [0, 0.06, 0]],
  ['chest', 'spine', [0, 0.13, 0]],
  ['neck', 'chest', [0, 0.14, 0]],
  ['head', 'neck', [0, 0.06, 0]],
  ['shoulderL', 'chest', [0.12, 0.11, 0]],
  ['upperArmL', 'shoulderL', [0.035, 0, 0]],
  ['foreArmL', 'upperArmL', [0, -0.19, 0]],
  ['handL', 'foreArmL', [0, -0.17, 0]],
  ['shoulderR', 'chest', [-0.12, 0.11, 0]],
  ['upperArmR', 'shoulderR', [-0.035, 0, 0]],
  ['foreArmR', 'upperArmR', [0, -0.19, 0]],
  ['handR', 'foreArmR', [0, -0.17, 0]],
  ['thighL', 'hips', [0.075, -0.02, 0]],
  ['shinL', 'thighL', [0, -0.21, 0]],
  ['footL', 'shinL', [0, -0.2, 0]],
  ['thighR', 'hips', [-0.075, -0.02, 0]],
  ['shinR', 'thighR', [0, -0.21, 0]],
  ['footR', 'shinR', [0, -0.2, 0]],
];
export const TIP: Partial<Record<BoneName, [number, number, number]>> = {
  head: [0, 0.3, 0], handL: [0, -0.09, 0], handR: [0, -0.09, 0], footL: [0, -0.02, 0.1], footR: [0, -0.02, 0.1],
};

// ---- poses ------------------------------------------------------------------------
// Euler angles in degrees, local to each bone. +x on the spine bends forward; -x on an
// arm or thigh swings it forward; -x on a forearm bends the elbow; +x on a shin bends the knee.

type PoseDef = Partial<Record<BoneName, [number, number, number]>> & { hipsY?: number; hipsZ?: number };

const REST: PoseDef = { upperArmL: [0, 0, 7], upperArmR: [0, 0, -7], foreArmL: [-8, 0, 0], foreArmR: [-8, 0, 0], hipsY: 0.46, hipsZ: 0 };
const mirrorArms = (a: [number, number, number], f: [number, number, number], h: [number, number, number] = [0, 0, 0]): PoseDef => ({
  upperArmL: a, upperArmR: [a[0], -a[1], -a[2]], foreArmL: f, foreArmR: [f[0], -f[1], -f[2]], handL: h, handR: [h[0], -h[1], -h[2]],
});
/** palms together at the heart */
const GASSHO: PoseDef = mirrorArms([-28, 0, -24], [-98, -38, 0], [0, 0, 18]);
const CROWN: PoseDef = { ...mirrorArms([-150, 0, -22], [-70, -20, 0], [0, 0, 10]), head: [8, 0, 0] };
const THROAT: PoseDef = mirrorArms([-55, 0, -26], [-112, -32, 0], [0, 0, 15]);
const KNEEL_HANDS_DOWN: PoseDef = {
  hipsY: 0.24, hipsZ: 0.05, spine: [38, 0, 0], chest: [22, 0, 0], neck: [-12, 0, 0],
  thighL: [-78, 0, 4], thighR: [-78, 0, -4], shinL: [88, 0, 0], shinR: [88, 0, 0], footL: [40, 0, 0], footR: [40, 0, 0],
  ...mirrorArms([-58, 0, -6], [-14, 0, 0]),
};
const LYING: PoseDef = {
  hipsY: 0.1, hipsZ: 0.32, hips: [88, 0, 0], spine: [4, 0, 0], neck: [-28, 0, 0], head: [-8, 0, 0],
  thighL: [2, 0, 3], thighR: [2, 0, -3], shinL: [4, 0, 0], shinR: [4, 0, 0], footL: [70, 0, 0], footR: [70, 0, 0],
  ...mirrorArms([-172, 0, -10], [-6, 0, 0]),
};
const LYING_JOINED: PoseDef = { ...LYING, ...mirrorArms([-174, 0, -2], [-10, -10, 0], [0, 0, 8]) };
/** sitting back on the heels (Thai and East Asian bows) */
const SEIZA: PoseDef = {
  hipsY: 0.17, hipsZ: -0.02, thighL: [-88, 0, 5], thighR: [-88, 0, -5], shinL: [172, 0, 0], shinR: [172, 0, 0], footL: [80, 0, 0], footR: [80, 0, 0],
};
const LOTUS_LEGS: PoseDef = {
  hipsY: 0.13, thighL: [-84, -20, 38], thighR: [-84, 20, -38], shinL: [148, 0, 0], shinR: [148, 0, 0], footL: [10, 0, 0], footR: [10, 0, 0],
};
const DHYANA: PoseDef = mirrorArms([-22, 0, -4], [-62, -28, 0], [0, 0, 22]);

/** [thigh, shin, foot] about x, for the left leg then the right; thighs spread `out` degrees */
type Leg = [number, number, number];
const legs = (l: Leg, r: Leg, out = 0): PoseDef => ({
  thighL: [l[0], 0, out], shinL: [l[1], 0, 0], footL: [l[2], 0, 0],
  thighR: [r[0], 0, -out], shinR: [r[1], 0, 0], footR: [r[2], 0, 0],
});
/** upper arms swung to `l` and `r` about x, elbows bent by `fl` and `fr` */
const swing = (l: number, r: number, fl: number, fr: number, out: number): PoseDef => ({
  upperArmL: [l, 0, out], upperArmR: [r, 0, -out], foreArmL: [fl, 0, 0], foreArmR: [fr, 0, 0],
});

// Holding C. The hip joint drops to 0.28 m; a thigh 60° forward with the knee bent 103°
// puts the ankle back at its standing height (3 cm), just ahead of the hips, foot flat.
const CROUCH_UPPER: PoseDef = { hipsY: 0.3, hipsZ: -0.03, chest: [8, 0, 0], neck: [-18, 0, 0] };
const CROUCH: PoseDef = {
  ...CROUCH_UPPER, spine: [28, 0, 0], head: [-8, 0, 0],
  ...legs([-60, 103, -43], [-60, 103, -43], 6), ...mirrorArms([-38, 0, 12], [-52, 0, 0]),
};
// The crouching walk, at the same height: each foot lands 24 cm ahead of the hips and
// leaves 4 cm behind them, so a 0.9 s cycle covers ground at CROUCH_SPEED (player.ts).
const CROUCH_CYCLE = 0.9;
const C_LAND: Leg = [-75, 63, 12], C_UNDER: Leg = [-70, 97, -27], C_LEAVE: Leg = [-40, 104, -50], C_LIFT: Leg = [-68, 122, -40];
// Holding Shift: a child's jog, leaning in, elbows bent. Per step: land, pass (the hips at
// their lowest, the other knee coming through), push off into a short flight.
const RUN_CYCLE = 0.48;
const R_LAND: Leg = [-35, 20, -5], R_PASS: Leg = [-5, 32, -25], R_PUSH: Leg = [22, 25, 30];
const R_KICK: Leg = [25, 60, 25], R_KNEE: Leg = [-45, 115, 25], R_REACH: Leg = [-55, 70, -5];
const RUN_UPPER: PoseDef = { chest: [4, 0, 0], neck: [-8, 0, 0] };

type Key = [number, PoseDef];

/** each named clip: keyframes (seconds) and whether it loops */
const CLIPS: Record<string, { keys: Key[]; loop: boolean }> = {
  idle: {
    loop: true,
    keys: [
      [0, { chest: [0, 0, 0], head: [0, 0, 0] }],
      [2, { chest: [-1.5, 0, 0], spine: [0, 0, 1], head: [-2, 6, 0], hipsY: 0.462 }],
      [4, { chest: [0, 0, 0], head: [0, 0, 0] }],
    ],
  },
  walk: {
    loop: true,
    keys: [
      [0, { thighL: [-26, 0, 0], shinL: [6, 0, 0], footL: [-10, 0, 0], thighR: [18, 0, 0], shinR: [22, 0, 0], footR: [14, 0, 0], ...mirrorArms([0, 0, 7], [-14, 0, 0]), upperArmL: [16, 0, 7], upperArmR: [-20, 0, -7], spine: [4, 6, 0], head: [-3, -5, 0], hipsY: 0.455 }],
      [0.25, { thighL: [-4, 0, 0], shinL: [6, 0, 0], thighR: [-12, 0, 0], shinR: [58, 0, 0], footR: [-10, 0, 0], upperArmL: [0, 0, 7], upperArmR: [0, 0, -7], spine: [4, 0, 0], hipsY: 0.475 }],
      [0.5, { thighR: [-26, 0, 0], shinR: [6, 0, 0], footR: [-10, 0, 0], thighL: [18, 0, 0], shinL: [22, 0, 0], footL: [14, 0, 0], upperArmR: [16, 0, -7], upperArmL: [-20, 0, 7], foreArmL: [-14, 0, 0], foreArmR: [-14, 0, 0], spine: [4, -6, 0], head: [-3, 5, 0], hipsY: 0.455 }],
      [0.75, { thighR: [-4, 0, 0], shinR: [6, 0, 0], thighL: [-12, 0, 0], shinL: [58, 0, 0], footL: [-10, 0, 0], upperArmL: [0, 0, 7], upperArmR: [0, 0, -7], spine: [4, 0, 0], hipsY: 0.475 }],
      [1, { thighL: [-26, 0, 0], shinL: [6, 0, 0], footL: [-10, 0, 0], thighR: [18, 0, 0], shinR: [22, 0, 0], footR: [14, 0, 0], upperArmL: [16, 0, 7], upperArmR: [-20, 0, -7], foreArmL: [-14, 0, 0], foreArmR: [-14, 0, 0], spine: [4, 6, 0], head: [-3, -5, 0], hipsY: 0.455 }],
    ],
  },
  run: {
    loop: true,
    keys: (() => {
      const s = RUN_CYCLE / 6;
      // the left foot lands with the right arm forward; the arms cross over as the legs do
      const leftLeads: PoseDef = { ...RUN_UPPER, ...swing(30, -40, -75, -100, 10), spine: [14, 6, 0], head: [-4, -5, 0] };
      const rightLeads: PoseDef = { ...RUN_UPPER, ...swing(-40, 30, -100, -75, 10), spine: [14, -6, 0], head: [-4, 5, 0] };
      const passing: PoseDef = { ...RUN_UPPER, ...swing(-5, -5, -90, -90, 10), spine: [14, 0, 0], head: [-4, 0, 0], hipsY: 0.425 };
      return [
        [0, { ...leftLeads, ...legs(R_LAND, R_KICK), hipsY: 0.43 }],
        [s, { ...passing, ...legs(R_PASS, R_KNEE) }],
        [2 * s, { ...rightLeads, ...legs(R_PUSH, R_REACH), hipsY: 0.455 }],
        [3 * s, { ...rightLeads, ...legs(R_KICK, R_LAND), hipsY: 0.43 }],
        [4 * s, { ...passing, ...legs(R_KNEE, R_PASS) }],
        [5 * s, { ...leftLeads, ...legs(R_REACH, R_PUSH), hipsY: 0.455 }],
        [6 * s, { ...leftLeads, ...legs(R_LAND, R_KICK), hipsY: 0.43 }],
      ] as Key[];
    })(),
  },
  // Space: the height comes from the jump itself (player.ts); this is the body in the air,
  // knees drawn up and arms out at the top, then the legs reaching down to land
  jump: {
    loop: false,
    keys: [
      [0, { ...legs([-10, 20, 15], [-10, 20, 15], 4), ...swing(-20, -20, -30, -30, 20), spine: [6, 0, 0] }],
      [0.16, { ...legs([-55, 85, 20], [-40, 75, 25], 4), ...swing(-60, -60, -35, -35, 40), spine: [-4, 0, 0], head: [-6, 0, 0] }],
      [0.42, { ...legs([-22, 30, 0], [-22, 30, 0], 4), ...swing(-30, -30, -25, -25, 28), spine: [6, 0, 0] }],
    ],
  },
  crouch: {
    loop: true,
    keys: [
      [0, { ...CROUCH }],
      [2, { ...CROUCH, chest: [6.5, 0, 0], hipsY: 0.296 }],
      [4, { ...CROUCH }],
    ],
  },
  crouchWalk: {
    loop: true,
    keys: (() => {
      const q = CROUCH_CYCLE / 4;
      // arms low and a little out for balance, swinging gently against the legs
      const arms = (l: number, r: number) => swing(l, r, -55, -55, 12);
      return [
        [0, { ...CROUCH_UPPER, ...legs(C_LAND, C_LEAVE, 6), ...arms(-24, -50), spine: [28, 4, 0], head: [-8, -3, 0] }],
        [q, { ...CROUCH_UPPER, ...legs(C_UNDER, C_LIFT, 6), ...arms(-38, -38), spine: [28, 0, 0], head: [-8, 0, 0] }],
        [2 * q, { ...CROUCH_UPPER, ...legs(C_LEAVE, C_LAND, 6), ...arms(-50, -24), spine: [28, -4, 0], head: [-8, 3, 0] }],
        [3 * q, { ...CROUCH_UPPER, ...legs(C_LIFT, C_UNDER, 6), ...arms(-38, -38), spine: [28, 0, 0], head: [-8, 0, 0] }],
        [4 * q, { ...CROUCH_UPPER, ...legs(C_LAND, C_LEAVE, 6), ...arms(-24, -50), spine: [28, 4, 0], head: [-8, -3, 0] }],
      ] as Key[];
    })(),
  },
  kneel: {
    loop: true,
    keys: [
      [0, { ...LOTUS_LEGS, ...DHYANA, spine: [2, 0, 0], head: [6, 0, 0] }],
      [2.5, { ...LOTUS_LEGS, ...DHYANA, spine: [3, 0, 0], chest: [-1.5, 0, 0], head: [7, 0, 0], hipsY: 0.132 }],
      [5, { ...LOTUS_LEGS, ...DHYANA, spine: [2, 0, 0], head: [6, 0, 0] }],
    ],
  },
  beads: {
    loop: true,
    keys: [
      [0, { ...LOTUS_LEGS, upperArmL: [-22, 0, -4], foreArmL: [-62, -28, 0], upperArmR: [-34, 0, 16], foreArmR: [-112, 30, 0], handR: [10, 0, 0], head: [10, 0, 0] }],
      [0.6, { ...LOTUS_LEGS, upperArmL: [-22, 0, -4], foreArmL: [-62, -28, 0], upperArmR: [-34, 0, 16], foreArmR: [-108, 30, 0], handR: [-14, 0, 0], head: [10, 0, 0] }],
      [1.2, { ...LOTUS_LEGS, upperArmL: [-22, 0, -4], foreArmL: [-62, -28, 0], upperArmR: [-34, 0, 16], foreArmR: [-112, 30, 0], handR: [10, 0, 0], head: [10, 0, 0] }],
    ],
  },
  palms: {
    loop: false,
    keys: [
      [0, {}],
      [0.5, { ...GASSHO }],
      [1.0, { ...GASSHO, spine: [14, 0, 0], neck: [8, 0, 0], head: [10, 0, 0] }],
      [1.6, { ...GASSHO }],
      [2.2, {}],
    ],
  },
  // Tibetan full prostration: palms at crown, throat and heart, kneel, slide flat, rise
  'tibetan-prostration': {
    loop: true,
    keys: [
      [0, { ...GASSHO }],
      [0.6, { ...CROWN }],
      [1.0, { ...THROAT }],
      [1.4, { ...GASSHO }],
      [2.2, { ...KNEEL_HANDS_DOWN }],
      [3.0, { ...LYING }],
      [3.4, { ...LYING_JOINED }],
      [3.9, { ...LYING_JOINED }],
      [4.6, { ...KNEEL_HANDS_DOWN }],
      [5.5, { ...GASSHO }],
      [6.0, { ...GASSHO }],
    ],
  },
  // Thai five-point bow, three times, kneeling on the heels
  'five-point': {
    loop: true,
    keys: (() => {
      const k: Key[] = [[0, { ...SEIZA, ...GASSHO }]];
      for (let i = 0; i < 3; i++) {
        const t = i * 2;
        k.push([t + 0.5, { ...SEIZA, ...mirrorArms([-72, 0, -20], [-128, -30, 0], [0, 0, 14]), head: [6, 0, 0] }]);
        k.push([t + 1.1, { ...SEIZA, hipsY: 0.2, hipsZ: 0.04, spine: [52, 0, 0], chest: [28, 0, 0], neck: [10, 0, 0], ...mirrorArms([-38, 0, -16], [-58, -10, 0], [-10, 0, 0]) }]);
        k.push([t + 1.5, { ...SEIZA, hipsY: 0.2, hipsZ: 0.04, spine: [52, 0, 0], chest: [28, 0, 0], neck: [10, 0, 0], ...mirrorArms([-38, 0, -16], [-58, -10, 0], [-10, 0, 0]) }]);
        k.push([t + 2, { ...SEIZA, ...GASSHO }]);
      }
      return k;
    })(),
  },
  // East Asian kneeling bow: kneel, forehead to the floor, palms lifted beside the head
  'east-asian-bow': {
    loop: true,
    keys: [
      [0, { ...GASSHO }],
      [0.9, { ...KNEEL_HANDS_DOWN }],
      [1.6, { ...SEIZA, hipsY: 0.2, hipsZ: 0.05, spine: [58, 0, 0], chest: [26, 0, 0], neck: [12, 0, 0], ...mirrorArms([-40, 0, -14], [-46, 0, 0]) }],
      [2.2, { ...SEIZA, hipsY: 0.2, hipsZ: 0.05, spine: [58, 0, 0], chest: [26, 0, 0], neck: [12, 0, 0], ...mirrorArms([-62, 0, -18], [-96, 0, 0], [40, 0, 0]) }],
      [2.8, { ...SEIZA, hipsY: 0.2, hipsZ: 0.05, spine: [58, 0, 0], chest: [26, 0, 0], neck: [12, 0, 0], ...mirrorArms([-40, 0, -14], [-46, 0, 0]) }],
      [3.6, { ...KNEEL_HANDS_DOWN }],
      [4.5, { ...GASSHO }],
      [5, { ...GASSHO }],
    ],
  },
  'standing-bow': {
    loop: true,
    keys: [
      [0, { ...GASSHO }],
      [0.9, { ...GASSHO, spine: [32, 0, 0], chest: [10, 0, 0], neck: [6, 0, 0] }],
      [1.6, { ...GASSHO, spine: [32, 0, 0], chest: [10, 0, 0], neck: [6, 0, 0] }],
      [2.5, { ...GASSHO }],
      [3, { ...GASSHO }],
    ],
  },
};

export const PALMS_SECONDS = 2.2;
export const BOW_SECONDS: Record<BowStyle, number> = {
  'tibetan-prostration': 6, 'five-point': 6, 'east-asian-bow': 5, 'standing-bow': 3,
};

// ---- clip baking -------------------------------------------------------------------

const D2R = Math.PI / 180;
const BONES = RIG.map(([n]) => n);
const ease = (x: number) => x * x * (3 - 2 * x);

function fullPose(p: PoseDef) {
  return { ...REST, ...p };
}

/** sample eased keyframes at 30 fps into quaternion and hip-position tracks */
function bakeClip(name: string, keys: Key[]) {
  const fps = 30;
  const end = keys[keys.length - 1][0];
  const frames = Math.max(2, Math.round(end * fps) + 1);
  const times = new Float32Array(frames);
  const quats: Record<string, number[]> = {};
  const hips: number[] = [];
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler();
  for (const b of BONES) quats[b] = [];
  for (let f = 0; f < frames; f++) {
    const t = Math.min(end, f / fps);
    times[f] = t;
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
    const [t0, p0] = keys[i], [t1, p1] = keys[Math.min(i + 1, keys.length - 1)];
    const k = t1 > t0 ? ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))) : 0;
    const a = fullPose(p0), b = fullPose(p1);
    for (const bone of BONES) {
      const ra = (a[bone] as [number, number, number] | undefined) ?? [0, 0, 0];
      const rb = (b[bone] as [number, number, number] | undefined) ?? [0, 0, 0];
      qa.setFromEuler(e.set(ra[0] * D2R, ra[1] * D2R, ra[2] * D2R));
      qb.setFromEuler(e.set(rb[0] * D2R, rb[1] * D2R, rb[2] * D2R));
      qa.slerp(qb, k);
      quats[bone].push(qa.x, qa.y, qa.z, qa.w);
    }
    hips.push(0, (a.hipsY ?? 0.46) + ((b.hipsY ?? 0.46) - (a.hipsY ?? 0.46)) * k, (a.hipsZ ?? 0) + ((b.hipsZ ?? 0) - (a.hipsZ ?? 0)) * k);
  }
  const tracks: THREE.KeyframeTrack[] = BONES.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, quats[b]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, hips));
  return new THREE.AnimationClip(name, end, tracks);
}

let clipCache: Map<string, THREE.AnimationClip> | null = null;
const clips = () => (clipCache ??= new Map(Object.entries(CLIPS).map(([n, c]) => [n, bakeClip(n, c.keys)])));

// ---- the body ------------------------------------------------------------------------

export interface Piece {
  geo: THREE.BufferGeometry; mat: Part; bones: BoneName[];
  /** set on the cloth and hair pieces, which the tests look up by name */
  name?: 'torso' | 'shawl' | 'skirt' | 'hem' | 'pelvis' | 'hair' | 'braid' | 'apron';
  /** settles flat over the legs when lying down */
  drape?: boolean;
  /** above this height the piece is tied to the hips alone, like a waistband (blends in over 10 cm below) */
  waist?: number;
  /** torso cloth: only the shoulder follows the upper arm; below it the cloth ignores the arms, so raising them doesn't drag the sides in */
  shoulders?: boolean;
}
const ARMS = new Set<BoneName>(['upperArmL', 'upperArmR']);

function buildSkeleton() {
  const bones = new Map<BoneName, THREE.Bone>();
  for (const [name, parent, off] of RIG) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...off);
    bones.set(name, b);
    if (parent) bones.get(parent)!.add(b);
  }
  return bones;
}

/** bone segments in bind space, for distance-based skin weights */
function segments(bones: Map<BoneName, THREE.Bone>) {
  bones.get('hips')!.updateMatrixWorld(true);
  const seg = new Map<BoneName, [THREE.Vector3, THREE.Vector3]>();
  for (const [name] of RIG) {
    const a = bones.get(name)!.getWorldPosition(new THREE.Vector3());
    const child = RIG.find(([, p]) => p === name);
    const b = child ? bones.get(child[0])!.getWorldPosition(new THREE.Vector3()) : a.clone().add(new THREE.Vector3(...(TIP[name] ?? [0, 0.05, 0])));
    seg.set(name, [a, b]);
  }
  // the chest segment runs up the middle to the neck, not out to a shoulder
  seg.set('chest', [bones.get('chest')!.getWorldPosition(new THREE.Vector3()), bones.get('neck')!.getWorldPosition(new THREE.Vector3())]);
  return seg;
}

function distToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const ab = b.clone().sub(a);
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

/** skin weights from the nearest allowed bones, falling off with distance */
function skin(piece: Piece, seg: Map<BoneName, [THREE.Vector3, THREE.Vector3]>) {
  const g = piece.geo;
  const pos = g.attributes.position;
  const idx = new Uint16Array(pos.count * 4), w = new Float32Array(pos.count * 4);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const ranked = piece.bones
      .map((b) => ({ i: BONES.indexOf(b), d: distToSegment(p, ...seg.get(b)!) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 4)
      .map((r) => ({ i: r.i, w: 1 / (Math.pow(r.d + 0.004, 5)) }));
    if (piece.shoulders) {
      const pull = 0.5 * ease(Math.min(1, Math.max(0, (p.y - 0.62) / 0.12)));
      for (const r of ranked) if (ARMS.has(BONES[r.i])) r.w *= pull;
    }
    const sum = ranked.reduce((s, r) => s + r.w, 0);
    ranked.forEach((r) => { r.w /= sum; });
    if (piece.waist !== undefined) {
      // a skirt that followed the thighs all the way up would peel away from the torso in a squat
      const tie = ease(Math.min(1, Math.max(0, (p.y - (piece.waist - 0.1)) / 0.1)));
      if (tie > 0) {
        const hips = BONES.indexOf('hips');
        let slot = ranked.find((r) => r.i === hips);
        ranked.forEach((r) => { r.w *= 1 - tie; });
        // the hips are always among a waist vertex's nearest bones; if not, they take the weakest one's place
        if (!slot) { slot = ranked[ranked.length - 1]; slot.i = hips; slot.w = 0; }
        slot.w += tie;
        const total = ranked.reduce((t, r) => t + r.w, 0);
        ranked.forEach((r) => { r.w /= total; });
      }
    }
    ranked.forEach((r, k) => { idx[i * 4 + k] = r.i; w[i * 4 + k] = r.w; });
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
  return g;
}

/** place a y-aligned geometry so it runs from a to b */
function along(geo: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3) {
  const dir = b.clone().sub(a);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return geo;
}

const clean = (g: THREE.BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  return out;
};

/**
 * The robe's lying-down shape, as a morph target. Standing, the skirt is a bell; rigidly
 * skinned, it stays a bell when the monk lies flat and gapes open at the hem. Draped
 * pieces instead settle over the legs: full height at the waist, flat from mid-thigh down.
 */
function addProneShape(geo: THREE.BufferGeometry, drape: boolean) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const mp = pos.clone(), mn = nor.clone();
  const n = new THREE.Vector3();
  if (drape) for (let i = 0; i < pos.count; i++) {
    const k = ease(Math.min(1, Math.max(0, (0.5 - pos.getY(i)) / 0.2)));
    const sx = 1 - k * 0.15, sz = 1 - k * 0.55;
    mp.setX(i, pos.getX(i) * sx);
    mp.setZ(i, pos.getZ(i) * sz);
    n.fromBufferAttribute(nor, i);
    n.set(n.x / sx, n.y, n.z / sz).normalize();
    mn.setXYZ(i, n.x, n.y, n.z);
  }
  geo.morphAttributes.position = [mp];
  geo.morphAttributes.normal = [mn];
  return geo;
}

/**
 * Hair: a shell 13 mm over the scalp, cut along a hairline that sits high at the brow and
 * low at the nape. Short, it stops above the ears; long, it covers them and the nape.
 */
function hairShell(long: boolean) {
  // fine enough that the cut reads as a line, not a staircase
  const shell = new THREE.SphereGeometry(0.213, 72, 44).toNonIndexed();
  shell.scale(1, 0.97, 0.95);
  const pos = shell.attributes.position, nor = shell.attributes.normal;
  const keptPos: number[] = [], keptNor: number[] = [];
  for (let t = 0; t < pos.count; t += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { x += pos.getX(t + k) / 3; y += pos.getY(t + k) / 3; z += pos.getZ(t + k) / 3; }
    // 1 over the face, 0 at the back of the head
    const front = (1 + Math.cos(Math.atan2(x, z))) / 2;
    const line = long ? -0.16 + 0.245 * front ** 1.6 : -0.1 + 0.185 * front;
    if (y < line) continue;
    for (let k = 0; k < 3; k++) {
      keptPos.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
      keptNor.push(nor.getX(t + k), nor.getY(t + k), nor.getZ(t + k));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(keptPos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(keptNor, 3));
  g.translate(0, 0.99, 0);
  return g;
}

/** the skirt's radius at a height, from its lathe profile */
function radiusAt(profile: THREE.Vector2[], y: number) {
  for (let k = 0; k < profile.length - 1; k++) {
    const a = profile[k], b = profile[k + 1];
    if (y <= a.y && y >= b.y) return a.x + (b.x - a.x) * ((a.y - y) / (a.y - b.y));
  }
  return y > profile[0].y ? profile[0].x : profile[profile.length - 1].x;
}

function bodyPieces(seg: Map<BoneName, [THREE.Vector3, THREE.Vector3]>, who: Who, dress: Dress): Piece[] {
  const P: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, mat: Piece['mat'], bones: BoneName[]) => P.push({ geo: clean(geo), mat, bones });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // head: big and round, shaved, with ears, eyes and brows
  const head = new THREE.SphereGeometry(0.2, 36, 26);
  head.scale(1, 0.97, 0.95);
  head.translate(0, 0.99, 0.0);
  add(head, 'skin', ['head']);
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.045, 14, 10);
    ear.scale(0.45, 1, 0.75);
    ear.translate(s * 0.197, 0.975, 0);
    add(ear, 'skin', ['head']);
    const eye = new THREE.SphereGeometry(0.02, 12, 8);
    eye.scale(0.9, 1.15, 0.5);
    eye.translate(s * 0.068, 0.995, 0.183);
    add(eye, 'dark', ['head']);
    const brow = new THREE.CapsuleGeometry(0.006, 0.035, 3, 6);
    brow.rotateZ(Math.PI / 2 + s * 0.12);
    brow.translate(s * 0.07, 1.045, 0.178);
    add(brow, 'dark', ['head']);
  }
  const nose = new THREE.SphereGeometry(0.016, 10, 8);
  nose.translate(0, 0.965, 0.193);
  add(nose, 'skin', ['head']);
  const neck = new THREE.CylinderGeometry(0.052, 0.058, 0.12, 16, 3, true);
  neck.translate(0, 0.83, 0.005);
  add(neck, 'skin', ['chest', 'neck', 'head']);
  // a monk is shaven; a man has short hair, a woman long hair in a braid down her back
  if (who !== 'monk') P.push({ name: 'hair', geo: hairShell(who === 'woman'), mat: 'hair', bones: ['head'] });
  if (who === 'woman') {
    // a bob falling round the sides and back to the chin, open over the face
    const bob = new THREE.LatheGeometry([
      new THREE.Vector2(0.216, 0.975), new THREE.Vector2(0.21, 0.93), new THREE.Vector2(0.197, 0.885), new THREE.Vector2(0.183, 0.85), new THREE.Vector2(0.176, 0.835),
    ], 40, Math.PI * 0.29, Math.PI * 1.42);
    bob.scale(1, 1, 0.95);
    P.push({ name: 'hair', geo: clean(bob), mat: 'hair', bones: ['head'] });
    const braid = along(new THREE.CapsuleGeometry(0.036, 0.26, 6, 12), V(0, 0.93, -0.205), V(0, 0.64, -0.18));
    P.push({ name: 'braid', geo: clean(braid), mat: 'hair', bones: ['head', 'neck', 'chest'] });
    // lashes flicking up at the outer corner of each eye
    for (const s of [-1, 1]) {
      const lash = new THREE.CapsuleGeometry(0.005, 0.016, 3, 6);
      lash.rotateZ(-s * 1.0);
      lash.translate(s * 0.087, 1.012, 0.17);
      add(lash, 'dark', ['head']);
    }
  }

  // torso: the shirt (a saffron dhonka on the monk), bare skin where the dress leaves it so
  const torsoProfile = [V(0.05, 0.815, 0), V(0.115, 0.8, 0), V(0.15, 0.76, 0), V(0.152, 0.68, 0), V(0.142, 0.58, 0), V(0.14, 0.5, 0), V(0.15, 0.44, 0)]
    .map((v) => new THREE.Vector2(v.x, v.y));
  const torso = new THREE.LatheGeometry(torsoProfile, 32);
  torso.scale(1, 1, 0.78);
  const torsoBones: BoneName[] = ['hips', 'spine', 'chest', 'upperArmL', 'upperArmR'];
  P.push({ name: 'torso', geo: clean(torso), mat: 'top', bones: torsoBones, shoulders: true });

  // the wrap (the monk's maroon zen, a kesa, a sabai): a shawl over the left shoulder and around the torso
  // It lies 12 mm over the shirt, from the waist up to a diagonal that climbs from the right
  // hip to the left shoulder. Each column of the mesh ends exactly on that line, so the
  // edge is a clean fold rather than a row of triangle tips.
  const shawlR = (y: number) => {
    const pts = torsoProfile;
    for (let k = 0; k < pts.length - 1; k++) if (y <= pts[k].y && y >= pts[k + 1].y) {
      return pts[k].x + (pts[k + 1].x - pts[k].x) * ((pts[k].y - y) / (pts[k].y - pts[k + 1].y)) + 0.012;
    }
    return pts[0].x + 0.012;
  };
  const SHAWL_SEGS = 48, SHAWL_ROWS = 12, WAIST = 0.44, NECK = torsoProfile[0].y;
  const shawlPos: number[] = [], shawlIdx: number[] = [];
  for (let c = 0; c < SHAWL_SEGS; c++) {
    const phi = (c / SHAWL_SEGS) * Math.PI * 2;
    const over = (y: number) => 0.47 + (shawlR(y) * Math.sin(phi) + 0.16) * 1.1 - y;
    let lo = WAIST, hi = NECK;
    if (over(hi) < 0) for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (over(mid) > 0) lo = mid; else hi = mid; }
    else lo = NECK;
    for (let row = 0; row <= SHAWL_ROWS; row++) {
      const y = WAIST + (lo - WAIST) * (row / SHAWL_ROWS), r = shawlR(y);
      shawlPos.push(r * Math.sin(phi), y, r * Math.cos(phi) * 0.8);
    }
    const a = c * (SHAWL_ROWS + 1), b = ((c + 1) % SHAWL_SEGS) * (SHAWL_ROWS + 1);
    for (let row = 0; row < SHAWL_ROWS; row++) shawlIdx.push(a + row, b + row, b + row + 1, a + row, b + row + 1, a + row + 1);
  }
  const shawlGeo = new THREE.BufferGeometry();
  shawlGeo.setAttribute('position', new THREE.Float32BufferAttribute(shawlPos, 3));
  shawlGeo.setIndex(shawlIdx);
  shawlGeo.computeVertexNormals();
  // skinned exactly like the shirt beneath, so the two move as one
  if (dress.shawl) P.push({ name: 'shawl', geo: clean(shawlGeo), mat: 'wrap', bones: torsoBones, shoulders: true });

  // the skirt (the monk's maroon shamthab), from the waist to the ankles, following the legs
  const skirtProfile = [new THREE.Vector2(0.153, 0.5), new THREE.Vector2(0.158, 0.42), new THREE.Vector2(0.17, 0.3), new THREE.Vector2(0.185, 0.15), new THREE.Vector2(0.2, 0.05), new THREE.Vector2(0.196, 0.035)];
  const skirt = new THREE.LatheGeometry(skirtProfile, 36);
  skirt.scale(1, 1, 0.85);
  const skirtBones: BoneName[] = ['hips', 'thighL', 'thighR', 'shinL', 'shinR'];
  const skirted = dress.legs === 'skirt';
  if (skirted) P.push({ name: 'skirt', geo: clean(skirt), mat: 'lower', bones: skirtBones, drape: true, waist: 0.46 });
  else {
    // trousers: the seat, tied at the waist like the skirt. It stays inside the shirt down to
    // the hem (0.44 m) and only then fills out, so the shirt hangs over the waistband.
    const seat = new THREE.LatheGeometry([
      new THREE.Vector2(0.128, 0.5), new THREE.Vector2(0.134, 0.46), new THREE.Vector2(0.14, 0.44), new THREE.Vector2(0.15, 0.415),
      new THREE.Vector2(0.135, 0.385), new THREE.Vector2(0.07, 0.362), new THREE.Vector2(0.001, 0.356),
    ], 32);
    seat.scale(1, 1, 0.76);
    P.push({ name: 'pelvis', geo: clean(seat), mat: 'lower', bones: skirtBones, waist: 0.46 });
  }
  if (dress.sash) {
    const sash = new THREE.LatheGeometry([
      new THREE.Vector2(0.158, 0.51), new THREE.Vector2(0.166, 0.5), new THREE.Vector2(0.168, 0.47), new THREE.Vector2(0.164, 0.45), new THREE.Vector2(0.157, 0.44),
    ], 36);
    sash.scale(1, 1, 0.85);
    P.push({ geo: clean(sash), mat: 'accent', bones: skirtBones, waist: 0.46 });
  }
  if (dress.apron && skirted) {
    // a Tibetan pangden: horizontal stripes down the front, just over the skirt and moving with it
    const STRIPES = 8, COLS = 8, TOP = 0.47, BOTTOM = 0.1, HALF = 0.105;
    const at = (x: number, y: number) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, radiusAt(skirtProfile, y) ** 2 - x * x)) * 0.85 + 0.007);
    for (let s = 0; s < STRIPES; s++) {
      const y0 = TOP + (BOTTOM - TOP) * (s / STRIPES), y1 = TOP + (BOTTOM - TOP) * ((s + 1) / STRIPES);
      const pts: number[] = [], idx: number[] = [];
      for (let r = 0; r <= 2; r++) for (let c = 0; c <= COLS; c++) {
        const p = at(-HALF + (2 * HALF * c) / COLS, y0 + (y1 - y0) * (r / 2));
        pts.push(p.x, p.y, p.z);
      }
      for (let r = 0; r < 2; r++) for (let c = 0; c < COLS; c++) {
        const a = r * (COLS + 1) + c, b = a + COLS + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const band = new THREE.BufferGeometry();
      band.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      band.setIndex(idx);
      band.computeVertexNormals();
      P.push({ name: 'apron', geo: clean(band), mat: APRON_STRIPES[s % APRON_STRIPES.length], bones: skirtBones, drape: true, waist: 0.46 });
    }
  }
  // the hem is closed underneath, so no pose ever looks up into a hollow robe
  const hem = skirtProfile[skirtProfile.length - 1];
  const capPos: number[] = [];
  const RINGS = 4, SEGS = 36;
  const rim = (ring: number, s: number) => {
    const r = hem.x * ring / RINGS, phi = (s / SEGS) * Math.PI * 2;
    return [r * Math.sin(phi), hem.y, r * Math.cos(phi) * 0.85];
  };
  for (let ring = 0; ring < RINGS; ring++) for (let s = 0; s < SEGS; s++) {
    const a = rim(ring, s), b = rim(ring + 1, s), c = rim(ring + 1, s + 1), d = rim(ring, s + 1);
    capPos.push(...a, ...c, ...b);
    if (ring > 0) capPos.push(...a, ...d, ...c);
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  cap.setAttribute('normal', new THREE.Float32BufferAttribute(capPos.map((_, i) => (i % 3 === 1 ? -1 : 0)), 3));
  if (skirted) P.push({ name: 'hem', geo: cap, mat: 'lower', bones: skirtBones, drape: true });

  // arms, each part covered as the dress says (the monk: the left upper arm under the shawl, the rest bare)
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    const [sa, sb] = seg.get(`upperArm${side}`)!;
    const [fa, fb] = seg.get(`foreArm${side}`)!;
    const [upperCover, foreCover] = side === 'L' ? [dress.arms[0], dress.arms[2]] : [dress.arms[1], dress.arms[3]];
    const upper = along(new THREE.CapsuleGeometry(0.044, sa.distanceTo(sb), 6, 14), sa, sb);
    add(upper, upperCover, ['chest', `shoulder${side}`, `upperArm${side}`, `foreArm${side}`]);
    const fore = along(new THREE.CapsuleGeometry(0.037, fa.distanceTo(fb), 6, 14), fa, fb);
    add(fore, foreCover, [`upperArm${side}`, `foreArm${side}`, `hand${side}`]);
    const hand = new THREE.SphereGeometry(0.042, 14, 10);
    hand.scale(0.75, 1.35, 0.55);
    hand.translate(fb.x + s * 0.002, fb.y - 0.045, fb.z);
    add(hand, 'skin', [`foreArm${side}`, `hand${side}`]);
    // legs (the trousers' legs, or seen under a skirt when kneeling) and feet
    const [ta, tb] = seg.get(`thigh${side}`)!;
    const [ka, kb] = seg.get(`shin${side}`)!;
    add(along(new THREE.CapsuleGeometry(0.058, ta.distanceTo(tb), 6, 14), ta, tb), 'lower', ['hips', `thigh${side}`, `shin${side}`]);
    add(along(new THREE.CapsuleGeometry(0.05, ka.distanceTo(kb), 6, 14), ka, kb), 'lower', [`thigh${side}`, `shin${side}`, `foot${side}`]);
    const foot = new THREE.SphereGeometry(0.045, 14, 10);
    foot.scale(0.85, 0.55, 1.6);
    foot.translate(kb.x, kb.y - 0.005, kb.z + 0.035);
    add(foot, 'feet', [`shin${side}`, `foot${side}`]);
  }
  return P;
}

// ---- the avatar ------------------------------------------------------------------------

// One body per who and dress, shared by every avatar wearing it: all the pieces merged into
// a single skinned geometry, each vertex tagged with the part it belongs to. One material
// then colours the parts from a palette, so an avatar is a single draw call (and one more in
// the shadow pass) whatever it wears.
const PART_ROUGHNESS: Record<Part, number> = { skin: 0.65, dark: 0.45, hair: 0.75, top: 0.85, wrap: 0.92, lower: 0.9, sleeve: 0.7, feet: 0.6, accent: 0.55 };
const DARK = 0x241a16;
const HAIR = 0x2b1d16;
const lookOf = (look: Look) => ({ who: look.who ?? 'monk', dress: look.dress ?? 'tibetan' });
const bodyCache = new Map<string, THREE.BufferGeometry>();
/** the body's pieces for who and dress, each skinned, tagged with its part and given its lying-down shape */
export function bodyParts(who: Who = 'monk', dress: DressId = 'tibetan', seg = segments(buildSkeleton())) {
  return bodyPieces(seg, who, dressFor(dress, who)).map((p) => {
    addProneShape(p.geo, !!p.drape);
    p.geo.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(p.geo.attributes.position.count).fill(PARTS.indexOf(p.mat)), 1));
    skin(p, seg);
    return p;
  });
}
function bodyGeometry(look: Look) {
  const { who, dress } = lookOf(look);
  const key = `${who}/${dress}`;
  let g = bodyCache.get(key);
  // welded afterwards: skinning runs per vertex, and unwelded triangles carry five times as many
  if (!g) bodyCache.set(key, (g = mergeVertices(mergeGeometries(bodyParts(who, dress).map((p) => p.geo))!)));
  return g;
}

/** the colour of each part, in PARTS order */
export function paletteOf(look: Look): number[] {
  const { who, dress } = lookOf(look);
  const d = dressFor(dress, who);
  const c = (x: Colour) => (x === 'skin' ? look.skin : x);
  const by: Record<Part, number> = {
    skin: look.skin, dark: DARK, hair: HAIR,
    top: look.shirt ?? c(d.top), wrap: look.robe ?? c(d.wrap), lower: look.robe ?? c(d.lower),
    sleeve: c(d.sleeve), feet: c(d.feet), accent: c(d.accent),
  };
  return PARTS.map((p) => by[p]);
}

function bodyMaterial(palette: THREE.Color[]) {
  // double-sided for the shawl, which is an open sheet
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  const n = PARTS.length;
  mat.onBeforeCompile = (shader) => {
    // the palette's colours are this avatar's own: changing them recolours it at once
    shader.uniforms.uPalette = { value: palette };
    shader.uniforms.uRough = { value: PARTS.map((p) => PART_ROUGHNESS[p]) };
    shader.vertexShader = 'attribute float part;\nvarying float vPart;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPart = part;');
    shader.fragmentShader = `uniform vec3 uPalette[${n}];\nuniform float uRough[${n}];\nvarying float vPart;\n`
      + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = uPalette[int(vPart + 0.5)];')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = uRough[int(vPart + 0.5)];');
  };
  return mat;
}

/** everything a pose can reach, around the feet: lets the renderer skip avatars out of view */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.55, 0.4), 1.3);
/** what the camera sees, for `update` to animate unseen and distant avatars less often */
export interface AvatarView { frustum: THREE.Frustum; eye: THREE.Vector3 }


// Motion-captured clips (CC0, Mesh2Motion) retargeted to this rig by scripts/mocap/build.ts,
// and stood up straight as they load (standUpright, below). They replace the hand-made idle,
// walk and sitting clips once loaded; the bows stay ours.
const MOCAP_FOR: Partial<Record<string, string>> = { idle: 'idle', walk: 'walkFormal', kneel: 'meditate' };
let mocap: Promise<Map<string, THREE.AnimationClip>> | null = null;
function loadMocap() {
  return (mocap ??= fetch('/animations/mocap.json')
    .then((r) => (r.ok ? r.json() : { clips: [] }))
    .then((j: { clips: THREE.AnimationClipJSON[] }) => new Map(j.clips.map((c) => {
      const clip = standUpright(THREE.AnimationClip.parse(c));
      return [clip.name, clip] as [string, THREE.AnimationClip];
    })))
    .catch(() => new Map()));
}

/** the trunk, each bone the child of the one before */
const TRUNK: BoneName[] = ['hips', 'spine', 'chest', 'neck', 'head'];
/** how far a rotation tips a bone's length forward (+z) from upright, radians */
const pitchOf = (q: THREE.Quaternion) => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  return Math.atan2(up.z, up.y);
};

/**
 * Stand a captured clip up straight. The captures stoop: standing, the pelvis tips about 10°
 * forward, the neck juts out 34° and the head hangs 11° (walking, a little more), which on this
 * rig's large head reads as a bent-over child. Each trunk bone loses its average forward tilt,
 * measured in the avatar's own frame, and keeps its sway about that average; the thighs keep
 * their own rotation in that frame, so the legs and feet move as captured.
 */
export function standUpright(clip: THREE.AnimationClip, fps = 30): THREE.AnimationClip {
  const track = (b: BoneName) => clip.tracks.find((t) => t.name === `${b}.quaternion`);
  const legs: BoneName[] = ['thighL', 'thighR'];
  const used = [...TRUNK, ...legs].map(track);
  if (used.some((t) => !t)) return clip;
  // the tracks keep keys at their own times: sample them all on one clock
  const frames = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times = Array.from({ length: frames }, (_, f) => (clip.duration * f) / (frames - 1));
  const read = used.map((t) => new THREE.QuaternionLinearInterpolant(t!.times, t!.values, 4, new Float32Array(4)));
  const local = times.map((t) => read.map((r) => new THREE.Quaternion().fromArray(r.evaluate(t)).normalize()));
  // each trunk bone's rotation in the avatar's frame, frame by frame
  const world = local.map((q) => {
    const w: THREE.Quaternion[] = [];
    TRUNK.forEach((_, i) => w.push(i ? w[i - 1].clone().multiply(q[i]) : q[i].clone()));
    return w;
  });
  const lean = TRUNK.map((_, i) => world.reduce((s, w) => s + pitchOf(w[i]), 0) / frames);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const upright = lean.map((a) => new THREE.Quaternion().setFromAxisAngle(xAxis, -a));
  const values = used.map(() => [] as number[]);
  world.forEach((w, f) => {
    const straight = w.map((q, i) => upright[i].clone().multiply(q));
    straight.forEach((q, i) => {
      const own = i ? straight[i - 1].clone().invert().multiply(q) : q;
      values[i].push(own.x, own.y, own.z, own.w);
    });
    // a thigh's rotation in the avatar's frame, kept: the new hips' inverse, then the old ones
    const turn = straight[0].clone().invert().multiply(w[0]);
    legs.forEach((_, j) => {
      const q = turn.clone().multiply(local[f][TRUNK.length + j]);
      values[TRUNK.length + j].push(q.x, q.y, q.z, q.w);
    });
  });
  const rebuilt = new Map(used.map((t, i) => [t!.name, new THREE.QuaternionKeyframeTrack(t!.name, times, values[i]).optimize()]));
  return new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.map((t) => rebuilt.get(t.name) ?? t), clip.blendMode);
}

export class Avatar {
  readonly root = new THREE.Group();
  private bones: Map<BoneName, THREE.Bone>;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private pose: Pose = 'idle';
  private bowStyle: BowStyle = 'tibetan-prostration';
  private time = 0;
  private body: THREE.SkinnedMesh;
  private palette: THREE.Color[];
  private _look: Look;
  private up = new THREE.Vector3();
  private reach = new THREE.Sphere();
  /** animation time not yet played, while ticking slowly */
  private owed = 0;
  private settleAt = 0;
  /** 0..1 walking speed, scales the gait */
  speed = 0;
  /** world-space point the head turns toward when idle (optional) */
  lookAt: THREE.Vector3 | null = null;

  constructor(look: Look = DEFAULT_LOOK) {
    this.bones = buildSkeleton();
    const hips = this.bones.get('hips')!;
    this.root.add(hips);
    // world matrices must be current before the skeleton computes its bind inverses
    segments(this.bones);
    const skeleton = new THREE.Skeleton(BONES.map((b) => this.bones.get(b)!));
    this._look = look;
    this.palette = paletteOf(look).map((c) => new THREE.Color(c));
    this.body = new THREE.SkinnedMesh(bodyGeometry(look), bodyMaterial(this.palette));
    this.body.castShadow = true;
    // skinned meshes are otherwise culled by their bind pose; this sphere holds every pose
    this.body.boundingSphere = REACH;
    this.body.bind(skeleton, new THREE.Matrix4());
    this.root.add(this.body);
    // spread the slow ticks of distant avatars over different frames
    this.owed = Math.random() * 0.1;
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const [name, clip] of clips()) {
      const a = this.mixer.clipAction(clip);
      if (!CLIPS[name].loop) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(name, a);
    }
    this.play('idle', 0);
    loadMocap().then((found) => this.useMocap(found));
  }

  /** swap in motion-captured clips for the poses that have them */
  private useMocap(found: Map<string, THREE.AnimationClip>) {
    for (const [pose, name] of Object.entries(MOCAP_FOR)) {
      const clip = found.get(name!);
      if (!clip) continue;
      const old = this.actions.get(pose)!;
      const next = this.mixer.clipAction(clip);
      this.actions.set(pose, next);
      // if the old clip is playing, hand over to the captured one smoothly
      if (this.current === old) {
        next.reset().play();
        next.crossFadeFrom(old, 0.4, false);
        this.current = next;
      }
    }
  }

  get currentPose() { return this.pose; }
  get look(): Look { return this._look; }

  /** change who this is or what they wear, in place: the body swaps and recolours, the pose carries on */
  setLook(look: Look) {
    this._look = look;
    this.body.geometry = bodyGeometry(look);
    paletteOf(look).forEach((c, i) => this.palette[i].setHex(c));
  }

  /** walking, bowing, or still blending from one pose to the next: the silhouette is changing */
  get moving() {
    return STEPPING.has(this.pose) || this.pose === 'jump' || this.pose === 'bow' || this.pose === 'palms' || this.time < this.settleAt;
  }

  setBowStyle(style: BowStyle) {
    if (style === this.bowStyle) return;
    this.bowStyle = style;
    if (this.pose === 'bow') this.play(style, 0.4);
  }

  /** world position between the eyes, for the first-person view */
  eyes(out = new THREE.Vector3()) {
    return this.bones.get('head')!.localToWorld(out.set(0, 0.13, 0.1));
  }

  setPose(pose: Pose) {
    if (pose === this.pose) return;
    this.pose = pose;
    this.settleAt = this.time + 1;
    const clip = pose === 'bow' ? this.bowStyle : pose;
    // sitting down and getting up deserve a slower blend than stepping off
    const slow = pose === 'kneel' || pose === 'beads' || pose === 'bow';
    // a jump is half a second long: its tuck has to show at once
    this.play(clip, slow ? 0.6 : pose === 'jump' ? 0.1 : 0.25);
  }

  private play(name: string, fade: number) {
    const next = this.actions.get(name);
    if (!next || next === this.current) return;
    next.reset();
    next.setEffectiveWeight(1);
    next.play();
    if (this.current && fade > 0) next.crossFadeFrom(this.current, fade, false);
    else this.current?.stop();
    this.current = next;
  }

  /**
   * Advance the animation. Given the camera's view, an avatar out of sight animates four
   * times a second and one sitting still in the distance eight times; the time skipped is
   * played on the next tick, so nothing drifts. Returns whether the avatar is in view.
   */
  update(dt: number, view?: AvatarView) {
    this.time += dt;
    let seen = true;
    if (view) {
      this.reach.copy(REACH).applyMatrix4(this.root.matrixWorld);
      seen = view.frustum.intersectsSphere(this.reach);
      const far = this.reach.center.distanceToSquared(view.eye);
      const every = !seen ? 0.25 : !this.moving && far > 14 * 14 ? 0.125 : 0;
      // a seated figure's shadow is a few pixels at this range
      this.body.castShadow = far < 35 * 35;
      this.owed += dt;
      if (this.owed < every) return seen;
      dt = this.owed;
      this.owed = 0;
    }
    const walk = this.actions.get('walk')!;
    walk.timeScale = 1.8 * Math.max(0.5, this.speed);
    this.mixer.update(dt);
    // procedural layer on top of the clip: breathing, and an idle glance toward a point
    const chest = this.bones.get('chest')!;
    chest.scale.setScalar(1 + Math.sin(this.time * 1.6) * 0.008);
    // as the pelvis tips over toward lying flat, the skirt settles onto the legs
    const upright = this.up.set(0, 1, 0).applyQuaternion(this.bones.get('hips')!.quaternion).y;
    this.body.morphTargetInfluences![0] = ease(Math.min(1, Math.max(0, (0.7 - upright) / 0.5)));
    if (this.lookAt && this.pose === 'idle') {
      const head = this.bones.get('head')!;
      const local = this.root.worldToLocal(this.lookAt.clone());
      const yaw = Math.max(-0.7, Math.min(0.7, Math.atan2(local.x, local.z)));
      head.rotation.y += yaw * 0.6;
    }
    return seen;
  }

  /** world position just above the head, for name tags */
  headTop(out: THREE.Vector3) {
    return this.bones.get('head')!.getWorldPosition(out).add(new THREE.Vector3(0, 0.42, 0));
  }

  dispose() {
    this.mixer.stopAllAction();
    (this.body.material as THREE.Material).dispose();
  }
}
