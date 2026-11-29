import { describe, expect, it } from 'vitest';
import { Hop, JUMP_HEIGHT } from '../src/player';

/** run a hop at 60 fps until it lands; its highest point and time in the air */
function flight(h: Hop) {
  let top = 0, t = 0;
  while (h.airborne && t < 5) {
    top = Math.max(top, h.update(1 / 60));
    t += 1 / 60;
  }
  return { top, t };
}

describe('jumping (Space)', () => {
  it('rises to the jump height and lands again in about half a second', () => {
    const h = new Hop();
    expect(h.start()).toBe(true);
    const { top, t } = flight(h);
    expect(top).toBeGreaterThan(JUMP_HEIGHT * 0.95);
    expect(top).toBeLessThanOrEqual(JUMP_HEIGHT + 1e-9);
    expect(t).toBeGreaterThan(0.4);
    expect(t).toBeLessThan(0.6);
    expect(h.lift).toBe(0);
    expect(h.airborne).toBe(false);
  });

  it('cannot jump again in mid-air, only once it has landed', () => {
    const h = new Hop();
    h.start();
    for (let f = 0; f < 10; f++) h.update(1 / 60);
    expect(h.start()).toBe(false);
    flight(h);
    expect(h.start()).toBe(true);
  });

  it('stays on the ground when nobody jumps', () => {
    const h = new Hop();
    for (let f = 0; f < 60; f++) expect(h.update(1 / 60)).toBe(0);
  });
});
