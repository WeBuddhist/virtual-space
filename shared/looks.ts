// What a visitor can look like, shared by the client and the Worker (which checks what it relays).

/** who: a shaven monk (the default), a man or a woman */
export const WHO = ['monk', 'man', 'woman'] as const;
export type Who = (typeof WHO)[number];

/** what they wear: monastic robes of three traditions, then lay dress */
export const DRESS_IDS = ['tibetan', 'theravada', 'zen', 'jeans', 'chuba', 'white'] as const;
export type DressId = (typeof DRESS_IDS)[number];

export const isWho = (x: unknown): x is Who => (WHO as readonly unknown[]).includes(x);
export const isDress = (x: unknown): x is DressId => (DRESS_IDS as readonly unknown[]).includes(x);
