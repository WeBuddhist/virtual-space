import type { Box2 } from '../../types';

// The Uṣṇīṣavijayā Puja of Siddhartha's Intent Taiwan (docs/rooms/ushnisha/reference.md):
// the puja's 壇城 (mandala shrine), as it stands in the hall in Taipei, set in the land the
// sadhana describes. Origin at the centre of the 壇城; its front faces −z, where visitors arrive.

/** the 壇城 at 0.7 of its real size, so a 1.1 m visitor stands to it as a person does in the photos */
export const S = 0.7;

/** the square base with its three gold medallions a side */
export const BASE = { half: 1.8 * S, h: 1.05 * S, plinth: 0.18 * S, band: 0.17 * S };
/** the two tiers above it, each with a band of gold rosettes */
export const T2 = { half: 1.4 * S, h: 0.32 * S };
export const T3 = { half: 1.05 * S, h: 0.32 * S };
/** the white steps up to the pavilion */
export const STEPS = { h: 0.08 * S, halves: [0.95 * S, 0.85 * S, 0.75 * S] };
/** the pavilion of gold columns and crystal curtains on top */
export const PAV = { half: 0.6 * S, h: 1.45 * S };

/** heights of each level's top */
export const Y2 = BASE.h;
export const Y3 = Y2 + T2.h;
export const YS = Y3 + T3.h;
export const YP = YS + STEPS.halves.length * STEPS.h;
export const YR = YP + PAV.h;

/** where visitors walk round the 壇城, clockwise */
export const KORA = 2.6;

/** the three rows of cushions before the front */
export const ROWS = [-6, -7.2, -8.4];
export const ROW_XS = [-3, -1.8, -0.6, 0.6, 1.8, 3];

export const SPAWN = { x: 0, z: -16 };
export const BURNER_AT = { x: 4.6, z: -10.5 };

/** the two pools of amṛta, either side */
export const POOLS = [
  { x: -9, z: 4, w: 6, d: 4 },
  { x: 9, z: 4, w: 6, d: 4 },
];

/** the wish-fulfilling trees round about, the way in kept clear */
export const TREES: [number, number][] = [
  [-14, -5], [-17, 7], [-12, 16], [12, 16], [17, 7], [14, -5],
  [-25, -2], [25, -2], [-22, 18], [22, 18], [-7, 28], [7, 28], [-20, -16], [20, -16],
];

export const BOUNDS: Box2 = { x0: -40, x1: 40, z0: -40, z1: 40 };
/** what phones get: the 壇城, its walk, the cushions, the burner and the way in */
export const AREA: Box2 = { x0: -14, x1: 14, z0: -20, z1: 12 };
