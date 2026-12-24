import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { NEAR, inSight } from '../src/rooms/sites/bodhgaya/blender/image';

describe('the image in the Blender-built temple', () => {
  it('is the statue of the present room, not a modelled one', () => {
    const [here, there] = ['blender/image.ts', 'shrine.ts'].map((f) => readFileSync(`src/rooms/sites/bodhgaya/${f}`, 'utf8').match(/\/models\/statues\/[\w-]+\.spz/)![0]);
    expect(here).toBe(there);
    expect(existsSync(`public${here}`)).toBe(true);
    expect(readdirSync('public/models/mahabodhi').filter((f) => f.startsWith('buddha'))).toEqual(['buddha-far.webp']);
  });
  it('is drawn for whoever can see it: at the gate, on the way in and on the mats', () => {
    for (const [x, z] of [[58, 1], [44, 0], [30, 0.5], [17, 0.8], [12, 1.5], [5.4, 1.6], [2.5, 0]]) expect(inSight(x, z), `${x} ${z}`).toBe(true);
  });
  it('is not drawn from behind the walls', () => {
    for (const [x, z] of [[-20, 0], [0, -16], [5, 18], [20, 6], [44, 9]]) expect(inSight(x, z), `${x} ${z}`).toBe(false);
  });
  it('is there in full before anyone is through the door', () => expect(NEAR).toBeGreaterThan(18));
});
