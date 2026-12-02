import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { standUpright } from '../src/avatar';

// the captured clips the avatar plays: standing, walking, sitting in meditation
const json = JSON.parse(readFileSync(new URL('../public/animations/mocap.json', import.meta.url), 'utf8')) as { clips: THREE.AnimationClipJSON[] };
const captured = (name: string) => THREE.AnimationClip.parse(json.clips.find((c) => c.name === name)!);

const TRUNK = ['hips', 'spine', 'chest', 'neck', 'head'];
const at = (clip: THREE.AnimationClip, bone: string, t: number) => {
  const k = clip.tracks.find((k) => k.name === `${bone}.quaternion`)!;
  return new THREE.Quaternion().fromArray(new THREE.QuaternionLinearInterpolant(k.times, k.values, 4, new Float32Array(4)).evaluate(t)).normalize();
};
/** each trunk bone's, then each thigh's, rotation in the avatar's frame at `t` */
function inFrame(clip: THREE.AnimationClip, t: number) {
  const out: Record<string, THREE.Quaternion> = {};
  let w = new THREE.Quaternion();
  for (const b of TRUNK) out[b] = w = w.clone().multiply(at(clip, b, t));
  for (const b of ['thighL', 'thighR']) out[b] = out.hips.clone().multiply(at(clip, b, t));
  return out;
}
const forward = (q: THREE.Quaternion) => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  return (Math.atan2(up.z, up.y) * 180) / Math.PI;
};
const samples = (clip: THREE.AnimationClip) => Array.from({ length: 31 }, (_, i) => (clip.duration * i) / 30);

describe('captured clips stood up straight', () => {
  for (const name of ['idle', 'walkFormal', 'meditate']) {
    const before = captured(name);
    const after = standUpright(before);

    it(`${name}: no bone of the trunk leans forward or back on average`, () => {
      for (const b of TRUNK) {
        const mean = samples(after).reduce((s, t) => s + forward(inFrame(after, t)[b]), 0) / 31;
        expect(Math.abs(mean), b).toBeLessThan(1.5);
      }
    });

    it(`${name}: keeps the sway, and the legs move as captured`, () => {
      for (const t of samples(before)) {
        const a = inFrame(before, t), b = inFrame(after, t);
        for (const leg of ['thighL', 'thighR']) expect(a[leg].angleTo(b[leg]), leg).toBeLessThan(0.02);
      }
      // the head's nod about its average is unchanged, within a degree
      const swing = (c: THREE.AnimationClip) => {
        const p = samples(c).map((t) => forward(inFrame(c, t).head));
        return Math.max(...p) - Math.min(...p);
      };
      expect(Math.abs(swing(after) - swing(before))).toBeLessThan(1);
    });
  }

  it('the standing clip leaned before: neck jutting, head bowed', () => {
    const before = captured('idle');
    const neck = samples(before).reduce((s, t) => s + forward(inFrame(before, t).neck), 0) / 31;
    expect(neck).toBeGreaterThan(20);
  });

  it('leaves a clip without a trunk alone', () => {
    const clip = new THREE.AnimationClip('x', 1, [new THREE.QuaternionKeyframeTrack('handL.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]);
    expect(standUpright(clip)).toBe(clip);
  });
});
