import { describe, expect, it } from 'vitest';
import { LEAF_SHARE_MIN, LOD_PIXELS, QualityGovernor, leafShare, lodLevel, pixelAngle, pixelRatioSteps, shadowDue, startStep } from '../src/quality';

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

describe('adaptive resolution', () => {
  /**
   * Run a governor on a machine whose frame time depends on the step it renders at (and,
   * for screens where frames snap to refresh intervals, on which frame it is).
   * Returns the step at every second and the times at which it changed.
   */
  function run(frameMs: (step: number, frame: number) => number, seconds: number, start = 1) {
    const g = new QualityGovernor(pixelRatioSteps(2), start);
    const perSecond: number[] = [], changes: number[] = [];
    let t = 0, frame = 0;
    while (t < seconds) {
      const dt = frameMs(g.step, frame++) / 1000;
      t += dt;
      if (g.sample(dt)) changes.push(t);
      while (perSecond.length < Math.floor(t)) perSecond.push(g.step);
    }
    return { g, perSecond, changes };
  }
  const share = (steps: number[], step: number) => steps.filter((s) => s === step).length / steps.length;
  /** a 120 Hz screen: frames land on 8.33 ms boundaries, so 80 fps is two quick frames and a slow one */
  const at120 = (fps: 120 | 80 | 60) => (frame: number) => (fps === 120 ? 8.33 : fps === 60 ? 16.67 : frame % 3 === 2 ? 16.67 : 8.33);

  it('earns the sharpest step on a machine that holds 60 fps there', () => {
    const { g, perSecond } = run(() => 16.7, 120);
    expect(g.step).toBe(0);
    expect(g.pixelRatio).toBe(2);
    expect(share(perSecond.slice(30), 0)).toBe(1);
  });

  it('goes back when the sharper step cannot hold full speed, and stops retrying so often', () => {
    // 60 fps at 1.5x, 48 fps at 2x
    const { g, perSecond, changes } = run((step) => (step === 0 ? 20.8 : 16.7), 600);
    expect(g.step).toBe(1);
    expect(g.pixelRatio).toBe(1.5);
    expect(share(perSecond, 1)).toBeGreaterThan(0.9);
    // each failed try waits longer than the last
    const tries = changes.filter((_, i) => i % 2 === 0);
    const waits = tries.slice(1).map((at, i) => at - tries[i]);
    expect(waits.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < waits.length; i++) expect(waits[i]).toBeGreaterThan(waits[i - 1] * 2);
  });

  it('keeps 120 fps on a 120 Hz screen rather than a sharper picture at 80', () => {
    // the laptop Bodh Gaya was tuned on: 120 fps at 1.5x, 80 at 2x
    const { g, perSecond } = run((step, f) => (step === 0 ? at120(80)(f) : at120(120)(f)), 600);
    expect(g.refresh).toBeCloseTo(1 / 120, 4);
    expect(g.step).toBe(1);
    expect(share(perSecond, 1)).toBeGreaterThan(0.9);
  });

  it('gives up sharpness to reach the screen\'s rate when that is all it takes', () => {
    // a small window starts at 2x and gets 80 fps there; one step down is 120
    const { g, perSecond } = run((step, f) => (step === 0 ? at120(80)(f) : at120(120)(f)), 300, 0);
    expect(g.step).toBe(1);
    expect(share(perSecond.slice(10), 1)).toBeGreaterThan(0.9);
  });

  it('keeps the sharp picture when a coarser one would not be any faster', () => {
    // held to 80 fps by something other than resolution
    const { g, perSecond } = run((_step, f) => at120(80)(f), 600, 0);
    expect(g.step).toBe(0);
    expect(share(perSecond, 0)).toBeGreaterThan(0.9);
  });

  it('steps down to the coarsest, without bloom, on a machine that is slow everywhere', () => {
    const { g, perSecond } = run(() => 33, 120);
    expect(g.step).toBe(3);
    expect(g.pixelRatio).toBe(1);
    expect(g.bloom).toBe(false);
    expect(share(perSecond.slice(20), 3)).toBe(1);
  });

  it('settles on the step that reaches 45 fps and keeps bloom there', () => {
    // 25 fps at 2x, 40 at 1.5x, 50 at 1.25x
    const { g, perSecond } = run((step) => [40, 25, 20, 15][step], 120, 0);
    expect(g.step).toBe(2);
    expect(g.bloom).toBe(true);
    expect(share(perSecond.slice(20), 2)).toBeGreaterThan(0.9);
  });

  it('never changes step more than once in four seconds', () => {
    const machines: ((step: number, frame: number) => number)[] = [
      () => 33, () => 16.7, (step) => (step === 0 ? 20.8 : 16.7), (step) => [40, 25, 20, 15][step],
      (step, f) => (step === 0 ? at120(80)(f) : at120(120)(f)), (_s, f) => at120(80)(f),
    ];
    for (const machine of machines) {
      for (const start of [0, 1]) {
        const { changes } = run(machine, 300, start);
        for (let i = 1; i < changes.length; i++) expect(changes[i] - changes[i - 1]).toBeGreaterThan(3.99);
      }
    }
  });
});

describe('levels of detail', () => {
  // a 1080-pixel-high view at the site's 55° field of view
  const px = pixelAngle(55, 1080);
  // the full mesh, then coarser copies off by 1, 2.5, 6 and 15 cm
  const errors = [0, 0.01, 0.025, 0.06, 0.15];

  it('knows how much a pixel spans', () => {
    expect(px).toBeCloseTo(0.00096, 5);
    // a lower render resolution makes each pixel span more
    expect(pixelAngle(55, 540)).toBeCloseTo(px * 2, 8);
    expect(pixelAngle(55, 0)).toBeGreaterThan(0);
  });

  it('draws the full mesh up close', () => {
    expect(lodLevel(errors, 0, px, 0)).toBe(0);
    expect(lodLevel(errors, 5, px, 0)).toBe(0);
  });

  it('draws coarser copies further away, never one off by more than LOD_PIXELS', () => {
    let last = 0;
    for (let d = 1; d <= 300; d += 1) {
      const level = lodLevel(errors, d, px, last);
      expect(level).toBeGreaterThanOrEqual(last);
      expect(errors[level] / (d * px)).toBeLessThanOrEqual(LOD_PIXELS + 1e-9);
      last = level;
    }
    expect(last).toBe(errors.length - 1);
    // 2.5 cm of error is too small to see from about 20 m (17 m, and the margin)
    expect(lodLevel(errors, 22, px, 0)).toBe(2);
  });

  it('goes coarser only with a margin, so it does not flick at the boundary', () => {
    const edge = errors[2] / (LOD_PIXELS * px); // where level 2 just becomes acceptable
    expect(lodLevel(errors, edge * 1.05, px, 1)).toBe(1);
    expect(lodLevel(errors, edge * 1.05, px, 2)).toBe(2);
    expect(lodLevel(errors, edge * 1.25, px, 1)).toBe(2);
  });

  it('a mesh with no coarser copies stays whole', () => {
    expect(lodLevel([0], 500, px, 0)).toBe(0);
  });
});

describe('leaf density', () => {
  const px = pixelAngle(55, 1080);

  it('draws every leaf while leaves are large enough to see', () => {
    expect(leafShare(0.27, 5, px)).toBe(1);
    expect(leafShare(0.27, 25, px)).toBe(1);
  });

  it('draws fewer leaves further away, as many as keep the crown covered', () => {
    const near = leafShare(0.27, 60, px), far = leafShare(0.27, 120, px);
    expect(near).toBeLessThan(1);
    // twice as far, a quarter as many (each drawn twice the size)
    expect(far).toBeCloseTo(near / 4, 6);
  });

  it('never thins a canopy past its floor', () => {
    expect(leafShare(0.27, 5000, px)).toBe(LEAF_SHARE_MIN);
  });
});
