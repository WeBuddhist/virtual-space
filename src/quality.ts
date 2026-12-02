// The rules that trade picture quality for frame time, kept free of the renderer so they
// can be tested on their own.

/** render-resolution steps, sharpest first, for a screen of this device pixel ratio */
export function pixelRatioSteps(devicePixelRatio: number) {
  const top = Math.min(2, devicePixelRatio || 1);
  return [...new Set([top, 1.5, 1.25, 1].filter((v) => v <= top))];
}

/** above this many rendered pixels, a canvas starts one step below its sharpest */
export const LARGE_CANVAS_PIXELS = 3e6;

/**
 * The step to start at. A laptop or desktop canvas at 2x is several megapixels, the largest
 * single cost of a frame, so those start one step down; sustained headroom earns the full
 * resolution back. Phones stay at their sharpest.
 */
export function startStep(steps: number[], cssWidth: number, cssHeight: number) {
  return steps.length > 1 && cssWidth * cssHeight * steps[0] * steps[0] > LARGE_CANVAS_PIXELS ? 1 : 0;
}

/**
 * Whether the sun's shadow map is due a redraw. It redraws every shadow caster on the site,
 * and nothing in it changes faster than a walking visitor: about 30 times a second while
 * someone in view is moving, about 10 otherwise (deer, flags, the slow sun).
 */
export function shadowDue(now: number, last: number, lively: boolean) {
  return now - last >= (lively ? 28 : 95);
}

/** the angle, in radians, that one rendered pixel spans across the middle of the view */
export function pixelAngle(fovDegrees: number, bufferHeight: number, zoom = 1) {
  return (2 * Math.tan((fovDegrees * Math.PI) / 360)) / zoom / Math.max(1, bufferHeight);
}

/** the most a coarser level of detail may be off by on screen, in pixels: too little to see */
export const LOD_PIXELS = 1.5;

/**
 * The level of detail to draw (0 is the full mesh): the coarsest whose error, in metres
 * (`errors`, finest first, errors[0] = 0), spans at most LOD_PIXELS at `distance` metres,
 * where one pixel spans `pixel` radians. Going coarser than `current` takes a margin, so a
 * mesh standing at the boundary does not flick between two levels.
 */
export function lodLevel(errors: number[], distance: number, pixel: number, current: number) {
  const span = Math.max(distance, 0.5) * pixel; // metres one pixel covers there
  for (let i = errors.length - 1; i > 0; i--) {
    if (errors[i] <= LOD_PIXELS * span * (i > current ? 0.85 : 1)) return i;
  }
  return 0;
}

/** leaves shorter than this on screen, in pixels, are drawn fewer and larger */
export const LEAF_PIXELS = 6;
/** the smallest share of its leaves a canopy draws, however far: each then 2.8 times the size */
export const LEAF_SHARE_MIN = 1 / 8;

/**
 * The share of a canopy's leaves to draw, for leaves `length` metres long at `distance`:
 * all of them while each spans LEAF_PIXELS or more, and fewer beyond. The canopy draws a
 * random sample of that size, each leaf scaled by 1/√share, so the crown keeps its cover.
 */
export function leafShare(length: number, distance: number, pixel: number) {
  const px = length / (Math.max(distance, 0.5) * pixel);
  return Math.min(1, Math.max(LEAF_SHARE_MIN, (px / LEAF_PIXELS) ** 2));
}

/** the screen refresh rates a frame-interval estimate is snapped to */
const REFRESH_RATES = [240, 165, 144, 120, 90, 75, 60, 50, 30];

/**
 * Adaptive resolution: frame rate first, sharpness second.
 *
 * It learns the screen's refresh rate from the fastest frames it sees (a 120 Hz laptop and
 * a 60 Hz monitor want different things), then:
 *  - below 45 fps it steps the resolution down, as far as it takes;
 *  - short of the screen's rate, it tries one step coarser and keeps it only if that
 *    actually bought frames (a scene held back by something else gains nothing from it);
 *  - holding the screen's rate, it tries one step sharper and keeps it only if the frame
 *    rate survives. Headroom at 1.5x says nothing about 2x.
 * A try that fails is undone, and the next one waits four times longer. One change at a
 * time, at least four seconds apart, so it settles instead of oscillating.
 */
export class QualityGovernor {
  /** index into `steps`: 0 is the sharpest */
  step: number;
  /** the screen's frame interval in seconds, as far as it has been seen */
  refresh = 1 / 30;
  private window: number[] = [];
  private time = 0;
  private cooldown = 0;
  private trial: { avg: number; sharper: boolean } | null = null;
  /** seconds to wait before the next try in each direction */
  private waitSharper = 8;
  private waitCoarser = 0;
  private sinceSharper = 0;
  private sinceCoarser = 0;

  constructor(readonly steps: number[], start = 0) {
    this.step = start;
  }

  get pixelRatio() { return this.steps[this.step]; }
  /** bloom is dropped at the coarsest step */
  get bloom() { return this.step < this.steps.length - 1; }

  /** feed every frame's real duration in seconds; true when the step changed */
  sample(seconds: number) {
    this.window.push(seconds);
    this.time += seconds;
    this.cooldown -= seconds;
    this.sinceSharper += seconds;
    this.sinceCoarser += seconds;
    if (this.time < 2 || this.cooldown > 0) return false;
    const avg = this.time / this.window.length;
    // the quicker frames are the ones that made a single refresh: snap them to a real rate
    const quick = this.window.sort((a, b) => a - b)[Math.floor(this.window.length / 4)];
    const rate = REFRESH_RATES.reduce((best, r) => (Math.abs(1 / r - quick) < Math.abs(1 / best - quick) ? r : best));
    this.refresh = Math.min(this.refresh, 1 / rate);
    this.window = [];
    this.time = 0;

    const last = this.steps.length - 1;
    const trial = this.trial;
    this.trial = null;
    let next = this.step;
    if (trial?.sharper && avg > trial.avg * 1.05) {
      // the sharper picture cost frames: back, and wait longer before trying again
      next = this.step + 1;
      this.waitSharper = Math.min(this.waitSharper * 4, 600);
    } else if (trial && !trial.sharper && avg > trial.avg * 0.92) {
      // the coarser picture bought nothing: resolution is not what holds this scene back
      next = this.step - 1;
      this.waitCoarser = Math.min(Math.max(this.waitCoarser, 8) * 4, 600);
    } else if (avg > 1 / 45 && this.step < last) {
      next = this.step + 1;
    } else if (avg > this.refresh * 1.2 && this.step < last && this.sinceCoarser > this.waitCoarser) {
      next = this.step + 1;
      this.trial = { avg, sharper: false };
    } else if (avg < this.refresh * 1.06 && avg <= 1 / 45 && this.step > 0 && this.sinceSharper > this.waitSharper) {
      next = this.step - 1;
      this.trial = { avg, sharper: true };
    }
    if (next === this.step) return false;
    if (next < this.step) this.sinceSharper = 0; else this.sinceCoarser = 0;
    this.step = next;
    this.cooldown = 4;
    return true;
  }
}
