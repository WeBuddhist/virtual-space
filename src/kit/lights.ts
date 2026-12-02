import * as THREE from 'three';

// Lamps light only what they reach. three.js shades every pixel of every lit material once
// for every point and spot light in the scene, even where a light cannot reach: past its
// cutoff distance, outside its cone, or with its intensity at zero (lamps by day). There
// it works out the full lighting with a colour of zero and adds nothing. A temple's lamps
// each light a few metres of it, so most of that work is wasted: skipping it took a fifth
// off the GPU time of a night frame in every temple (1080p: 38 → 30 ms at Namdroling,
// 51 → 41 ms at the Mahabodhi gate), with the picture unchanged to the last bit or two.
//
// The fix is a branch around each light's shading on what three.js already knows: a light
// whose colour came out zero at this pixel (`directLight.visible` false) is skipped. The
// picture is the same, since a zero colour adds nothing; a GPU skips the work wherever a
// whole group of neighbouring pixels falls outside the light, which is almost everywhere.
// The patch goes into the shader source before anything compiles, and the number of
// lights never changes, so it costs no extra compiles.

const SHADE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/** where each loop's shading starts: after the light's colour is known (and, for spots, after the projected texture lookup, which needs every pixel along) */
const AFTER = ['getPointLightInfo( pointLight, geometryPosition, directLight );', '#undef SPOT_LIGHT_MAP_INDEX'];
const GUARD = 'if ( directLight.visible ) {';

/** `chunk` with each light loop's shading inside the guard, or null if it is not shaped as expected */
export function guardLights(chunk: string) {
  let out = chunk;
  for (const after of AFTER) {
    const a = out.indexOf(after);
    const b = a < 0 ? -1 : out.indexOf(SHADE, a);
    if (b < 0) return null;
    const start = a + after.length, end = b + SHADE.length;
    out = `${out.slice(0, start)}\n\t\t${GUARD}\n${out.slice(start, end)}\n\t\t}${out.slice(end)}`;
  }
  return out;
}

/** Patch three.js's lighting once, before the first shader compiles. True when it is in place. */
export function lampsOnlyWhereTheyReach() {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(GUARD)) return true;
  const guarded = guardLights(chunk);
  if (!guarded) {
    // a three.js upgrade reshaped the chunk: every lamp shades everywhere again, as before
    console.warn('lamp culling not applied: three.js lights_fragment_begin has changed');
    return false;
  }
  (THREE.ShaderChunk as Record<string, string>).lights_fragment_begin = guarded;
  return true;
}
