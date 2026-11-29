import { describe, expect, it } from 'vitest';
import { pixelRatioSteps, shadowDue, startStep } from '../src/quality';

describe('render resolution', () => {
  it('offers steps from the screen\'s own ratio down to 1, never above 2', () => {
    expect(pixelRatioSteps(1)).toEqual([1]);
    expect(pixelRatioSteps(1.5)).toEqual([1.5, 1.25, 1]);
    expect(pixelRatioSteps(2)).toEqual([2, 1.5, 1.25, 1]);
    expect(pixelRatioSteps(3)).toEqual([2, 1.5, 1.25, 1]);
    expect(pixelRatioSteps(0)).toEqual([1]);
  });

  it('starts a laptop-sized canvas one step down', () => {
    expect(startStep(pixelRatioSteps(2), 1512, 982)).toBe(1);
    expect(startStep(pixelRatioSteps(2), 2560, 1440)).toBe(1);
    expect(startStep(pixelRatioSteps(1.5), 1920, 1080)).toBe(1);
  });

  it('leaves phones and small windows at their sharpest', () => {
    expect(startStep(pixelRatioSteps(3), 390, 844)).toBe(0);
    expect(startStep(pixelRatioSteps(2), 494, 782)).toBe(0);
  });

  it('has nowhere to step down to on a 1x screen', () => {
    expect(startStep(pixelRatioSteps(1), 2560, 1440)).toBe(0);
  });
});

describe('sun shadow redraws', () => {
  /** redraws over one second of frames at the given rate */
  function redraws(fps: number, lively: boolean) {
    let last = -Infinity, n = 0;
    for (let f = 0; f < fps; f++) {
      const now = (f * 1000) / fps;
      if (shadowDue(now, last, lively)) { last = now; n++; }
    }
    return n;
  }

  it('redraws every second frame at 60 fps while someone is moving', () => {
    expect(redraws(60, true)).toBe(30);
  });

  it('redraws about ten times a second when all is still', () => {
    expect(redraws(60, false)).toBeGreaterThanOrEqual(9);
    expect(redraws(60, false)).toBeLessThanOrEqual(11);
  });

  it('never falls behind a walker on a slow device: every frame at 30 fps', () => {
    expect(redraws(30, true)).toBe(30);
  });

  it('always draws the first time', () => {
    expect(shadowDue(0, -Infinity, false)).toBe(true);
  });
});
