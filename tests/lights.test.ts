import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { guardLights, lampsOnlyWhereTheyReach } from '../src/kit/lights';

const original = THREE.ShaderChunk.lights_fragment_begin;

// three.js unrolls the light loops before compiling, matching the loop's closing brace
// lazily (WebGLProgram.js unrollLoops); the guard's own braces must not confuse it
const unrollPattern = /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;
const unroll = (s: string, n: number) => s.replace(/NUM_\w+_LIGHTS\b/g, String(n)).replace(unrollPattern, (_, a, b, body) => {
  let out = '';
  for (let i = +a; i < +b; i++) out += `{${body.replace(/\[\s*i\s*\]/g, `[ ${i} ]`)}}`;
  return out;
});
const balanced = (s: string) => {
  let depth = 0;
  for (const c of s) {
    if (c === '{') depth++;
    if (c === '}' && --depth < 0) return false;
  }
  return depth === 0;
};
const section = (s: string, from: string, to: string) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)));

describe('lamps light only what they reach', () => {
  const guarded = guardLights(original)!;

  it('fits the three.js this project uses', () => {
    expect(guarded).not.toBeNull();
  });

  it('skips the shading of point and spot lights where they add nothing, and of those only', () => {
    const point = section(guarded, 'NUM_POINT_LIGHTS > 0', '#endif\n\n#if ( NUM_SPOT');
    const spot = section(guarded, 'NUM_SPOT_LIGHTS > 0', '#if ( NUM_DIR_LIGHTS');
    const sun = section(guarded, 'NUM_DIR_LIGHTS > 0', '#if ( NUM_RECT_AREA');
    for (const s of [point, spot]) {
      const guard = s.indexOf('if ( directLight.visible ) {');
      expect(guard).toBeGreaterThan(s.indexOf('LightInfo('));
      expect(s.indexOf('RE_Direct(')).toBeGreaterThan(guard);
    }
    // shadows of a light that adds nothing are not looked up either
    expect(point.indexOf('getPointShadow(')).toBeGreaterThan(point.indexOf('if ( directLight.visible )'));
    expect(spot.indexOf('getShadow(')).toBeGreaterThan(spot.indexOf('if ( directLight.visible )'));
    // a spot's projected texture is read by every pixel, as texture reads need their neighbours
    expect(spot.indexOf('texture2D(')).toBeLessThan(spot.indexOf('if ( directLight.visible )'));
    expect(sun).not.toContain('directLight.visible ) {');
  });

  it('changes nothing else', () => {
    const shade = 'reflectedLight );';
    const plain = guarded.split('\n\t\tif ( directLight.visible ) {\n').join('').split(`${shade}\n\t\t}`).join(shade);
    expect(plain).toBe(original);
  });

  it('still unrolls into well-formed loops', () => {
    expect(balanced(guarded)).toBe(true);
    const unrolled = unroll(guarded, 3);
    expect(unrolled).not.toContain('#pragma unroll_loop_start');
    expect(balanced(unrolled)).toBe(true);
    expect(unrolled.match(/if \( directLight\.visible \) \{/g)).toHaveLength(6);
    expect(unrolled).toContain('pointLights[ 2 ]');
  });

  it('leaves a chunk it does not recognise alone', () => {
    expect(guardLights('void main() {}')).toBeNull();
  });

  it('patches three.js once, however often it is called', () => {
    expect(lampsOnlyWhereTheyReach()).toBe(true);
    expect(lampsOnlyWhereTheyReach()).toBe(true);
    expect(THREE.ShaderChunk.lights_fragment_begin).toBe(guarded);
  });
});
