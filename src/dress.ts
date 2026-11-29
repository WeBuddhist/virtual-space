import type { DressId, Who } from '../shared/looks';

// What the avatar can wear. A dress is a recipe for the one skinned body in avatar.ts: which
// pieces it has (a skirt or trousers, a cloth over the left shoulder, a sash, an apron), what
// covers each arm, and a colour for each part of the palette.

/** the colour slots of the body; every vertex belongs to one */
export const PARTS = ['skin', 'dark', 'hair', 'top', 'wrap', 'lower', 'sleeve', 'feet', 'accent'] as const;
export type Part = (typeof PARTS)[number];

/** a colour, or the wearer's own skin (a bare shoulder, bare feet) */
export type Colour = number | 'skin';
/** what covers an arm segment */
export type Cover = 'skin' | 'top' | 'wrap' | 'sleeve';

export interface Dress {
  /** the torso cloth: a shirt, a T-shirt, an under-robe */
  top: Colour;
  /** the cloth over the left shoulder (robe, kesa, sabai); stripes on an apron where there is none */
  wrap: Colour;
  /** the skirt or trousers, and the legs seen under a skirt when kneeling */
  lower: Colour;
  sleeve: Colour;
  feet: Colour;
  accent: Colour;
  /** a cloth wrapped over the left shoulder, rising from the right hip */
  shawl: boolean;
  legs: 'skirt' | 'trousers';
  /** upper left, upper right, left forearm, right forearm */
  arms: [Cover, Cover, Cover, Cover];
  /** a band at the waist, in the accent colour */
  sash: boolean;
  /** a striped apron down the front of the skirt (a Tibetan pangden) */
  apron: boolean;
}

const SHOES = 0x241a16;
const BARE = { sash: false, apron: false } as const;

const DRESSES: Record<DressId, Dress> = {
  // the zen (maroon shawl) and shamthab (skirt) over a saffron dhonka: the default
  tibetan: {
    ...BARE, top: 0xd9a12b, wrap: 0x7a1f22, lower: 0x7a1f22, sleeve: 0x7a1f22, feet: SHOES, accent: 0xd9a12b,
    shawl: true, legs: 'skirt', arms: ['wrap', 'skin', 'skin', 'skin'],
  },
  // the saffron robe of Thailand and Sri Lanka: over the left shoulder and arm, the right bare, barefoot
  theravada: {
    ...BARE, top: 'skin', wrap: 0xdc8a30, lower: 0xcf7e2a, sleeve: 0xdc8a30, feet: 'skin', accent: 0xdc8a30,
    shawl: true, legs: 'skirt', arms: ['wrap', 'skin', 'wrap', 'skin'],
  },
  // the black koromo with its long sleeves, a brown kesa over it, white tabi
  zen: {
    ...BARE, top: 0x2b2830, wrap: 0x6e5233, lower: 0x2b2830, sleeve: 0x2b2830, feet: 0xefece4, accent: 0x6e5233,
    shawl: true, legs: 'skirt', arms: ['sleeve', 'sleeve', 'sleeve', 'sleeve'],
  },
  jeans: {
    ...BARE, top: 0xeeeae2, wrap: 0xeeeae2, lower: 0x3d5f8f, sleeve: 0xeeeae2, feet: 0xdedad2, accent: 0x2b2b2b,
    shawl: false, legs: 'trousers', arms: ['top', 'top', 'skin', 'skin'],
  },
  // the long Tibetan chuba with its sash; a woman's goes sleeveless over a silk blouse, with a striped apron
  chuba: {
    top: 0x3b3040, wrap: 0x2f7d6c, lower: 0x3b3040, sleeve: 0x3b3040, feet: 0x2a211c, accent: 0xe0b23c,
    shawl: false, legs: 'skirt', arms: ['top', 'top', 'top', 'top'], sash: true, apron: false,
  },
  // the white lay devotees wear to the temple: shirt and trousers, or a skirt and a white sabai
  white: {
    ...BARE, top: 0xf3f1ea, wrap: 0xfbfaf5, lower: 0xeeebe2, sleeve: 0xf3f1ea, feet: 'skin', accent: 0xeeebe2,
    shawl: false, legs: 'trousers', arms: ['top', 'top', 'top', 'top'],
  },
};

/** how some dresses differ when a woman wears them */
const FOR_WOMEN: Partial<Record<DressId, Partial<Dress>>> = {
  chuba: { sleeve: 0xe7a7b6, arms: ['sleeve', 'sleeve', 'sleeve', 'sleeve'], apron: true },
  white: { shawl: true, legs: 'skirt' },
};

export function dressFor(id: DressId, who: Who): Dress {
  return who === 'woman' ? { ...DRESSES[id], ...FOR_WOMEN[id] } : DRESSES[id];
}

/** the apron's stripes, top to bottom, cycling through these parts of the palette */
export const APRON_STRIPES: Part[] = ['accent', 'wrap', 'sleeve', 'top'];

/** monks are shaven; robes suit them, and lay dress suits a man or a woman */
export const MONASTIC: ReadonlySet<DressId> = new Set<DressId>(['tibetan', 'theravada', 'zen']);
