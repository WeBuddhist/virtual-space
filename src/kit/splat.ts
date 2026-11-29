import type * as Spark from '@sparkjsdev/spark';

// The lifelike statues are Gaussian splats, for desktops. Phones keep the sculpted stand-ins
// the sites already show while a splat loads, and never download the splat library (2.8 MB)
// or the splats themselves (up to 5 MB each). The library is imported only on demand, so it
// is its own chunk that a phone never fetches.

let enabled = true;
let lib: Promise<typeof Spark> | null = null;

/** set before the site is built: false on a phone */
export function setSplats(on: boolean) { enabled = on; }
export function splatsEnabled() { return enabled; }

/** hand the splat library to `use` once it has loaded; on a phone, never */
export function withSpark(use: (spark: typeof Spark) => void) {
  if (!enabled) return;
  (lib ??= import('@sparkjsdev/spark')).then(use).catch((e) => console.warn('splats unavailable', e));
}
