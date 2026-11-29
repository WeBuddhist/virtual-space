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
