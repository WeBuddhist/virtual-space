import type * as Spark from '@sparkjsdev/spark';

// The lifelike statues are Gaussian splats, on every device: a phone sees each temple's image
// as whole as a desktop does. The sites show sculpted stand-ins while a splat loads, and keep
// them if it cannot. The library (2.8 MB) is imported on demand, so it is its own chunk,
// fetched after the temple's own script.

let lib: Promise<typeof Spark> | null = null;

/** hand the splat library to `use` once it has loaded; resolves when `use` is done, or cannot be */
export function withSpark(use: (spark: typeof Spark) => unknown): Promise<unknown> {
  return (lib ??= import('@sparkjsdev/spark')).then(use).catch((e) => console.warn('splats unavailable', e));
}
