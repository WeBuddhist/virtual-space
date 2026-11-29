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

/**
 * Adaptive resolution. While frames run long it steps the render resolution down; with
 * sustained headroom it tries the next sharper step. One step at a time, a few seconds
 * apart, so it settles instead of oscillating.
 *
 * A sharper step is on probation: headroom at 1.5x says nothing about 2x. If the step it
 * just tried cannot hold the full frame rate it goes back, and waits four times longer
 * before trying again, rather than sitting at a sharper picture that stutters.
 */
export class QualityGovernor {
  /** index into `steps`: 0 is the sharpest */
  step: number;
  private time = 0;
  private frames = 0;
  private cooldown = 0;
  private probation = false;
  /** seconds of headroom wanted before trying a sharper step */
  private patience = 8;

  constructor(readonly steps: number[], start = 0) {
    this.step = start;
  }

  get pixelRatio() { return this.steps[this.step]; }
  /** bloom is dropped at the coarsest step */
  get bloom() { return this.step < this.steps.length - 1; }

  /** feed every frame's real duration in seconds; true when the step changed */
  sample(seconds: number) {
    this.time += seconds;
    this.frames++;
    this.cooldown -= seconds;
    if (this.time < 2 || this.cooldown > 0) return false;
    const avg = this.time / this.frames;
    this.time = 0;
    this.frames = 0;
    const slow = avg > 1 / 45, full = avg < 1 / 57, coarsest = this.step === this.steps.length - 1;
    let next = this.step;
    if (this.probation && !full && !coarsest) {
      next = this.step + 1;
      this.patience = Math.min(this.patience * 4, 600);
    } else if (slow && !coarsest) next = this.step + 1;
    else if (full && this.cooldown < -this.patience && this.step > 0) next = this.step - 1;
    const sharper = next < this.step;
    if (next === this.step) { this.probation = false; return false; }
    this.step = next;
    this.probation = sharper;
    this.cooldown = 4;
    return true;
  }
}
