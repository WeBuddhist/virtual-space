import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Avatar, PARTS, bodyParts, paletteOf, type Piece } from '../src/avatar';
import { DRESS_IDS, WHO } from '../shared/looks';

vi.stubGlobal('fetch', async () => ({
  ok: true,
  json: async () => JSON.parse(readFileSync(new URL('../public/animations/mocap.json', import.meta.url), 'utf8')),
}));

const body = (a: Avatar) => a.root.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
const names = (parts: Piece[]) => new Set(parts.map((p) => p.name).filter(Boolean));
const SKIN = 0xd8a47c;
const colour = (who: (typeof WHO)[number], dress: (typeof DRESS_IDS)[number], part: (typeof PARTS)[number]) =>
  paletteOf({ who, dress, skin: SKIN })[PARTS.indexOf(part)];

describe('every who in every dress', () => {
  const combos = WHO.flatMap((who) => DRESS_IDS.map((dress) => [who, dress] as const));

  it.each(combos)('builds %s in %s as one light, welded, fully weighted mesh', (who, dress) => {
    const g = body(new Avatar({ who, dress, skin: SKIN })).geometry;
    expect(g.index).not.toBeNull();
    expect(g.attributes.position.count).toBeLessThan(7500);
    expect(g.morphAttributes.position).toHaveLength(1);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const part = g.attributes.part.getX(i);
      expect(Number.isInteger(part) && part >= 0 && part < PARTS.length).toBe(true);
      let w = 0;
      for (let k = 0; k < 4; k++) w += g.attributes.skinWeight.getComponent(i, k);
      expect(w).toBeCloseTo(1, 4);
    }
  });

  it('shares one geometry between avatars that look alike, and only them', () => {
    const a = body(new Avatar({ who: 'woman', dress: 'chuba', skin: SKIN })).geometry;
    expect(body(new Avatar({ who: 'woman', dress: 'chuba', skin: 0x8a5a3a })).geometry).toBe(a);
    expect(body(new Avatar({ who: 'man', dress: 'chuba', skin: SKIN })).geometry).not.toBe(a);
  });
});

describe('who', () => {
  it('shaves the monk, gives a man short hair and a woman long hair in a braid', () => {
    expect(names(bodyParts('monk', 'tibetan')).has('hair')).toBe(false);
    const man = names(bodyParts('man', 'jeans')), woman = names(bodyParts('woman', 'jeans'));
    expect(man.has('hair') && !man.has('braid')).toBe(true);
    expect(woman.has('hair') && woman.has('braid')).toBe(true);
    // a woman's hair comes further down, over the ears and the nape
    const low = (p: Piece[]) => Math.min(...Array.from({ length: p.find((x) => x.name === 'hair')!.geo.attributes.position.count },
      (_, i) => p.find((x) => x.name === 'hair')!.geo.attributes.position.getY(i)));
    expect(low(bodyParts('woman', 'jeans'))).toBeLessThan(low(bodyParts('man', 'jeans')) - 0.04);
  });

  it('keeps the braid clear of the back', () => {
    const p = bodyParts('woman', 'jeans');
    const braid = p.find((x) => x.name === 'braid')!.geo.attributes.position;
    const torso = p.find((x) => x.name === 'torso')!.geo.attributes.position;
    let back = 0;
    for (let i = 0; i < torso.count; i++) back = Math.min(back, torso.getZ(i));
    for (let i = 0; i < braid.count; i++) if (braid.getY(i) < 0.8) expect(braid.getZ(i)).toBeLessThan(back - 0.01);
  });
});

describe('dress', () => {
  it('wears robes as a shawl over a skirt, and jeans as trousers with no shawl', () => {
    for (const robes of ['tibetan', 'theravada', 'zen'] as const) {
      const n = names(bodyParts('monk', robes));
      expect(n.has('shawl') && n.has('skirt') && n.has('hem') && !n.has('pelvis')).toBe(true);
    }
    const jeans = names(bodyParts('man', 'jeans'));
    expect(jeans.has('pelvis') && !jeans.has('skirt') && !jeans.has('hem') && !jeans.has('shawl')).toBe(true);
  });

  it('leaves the right shoulder bare in Theravada robes, the left arm covered to the wrist', () => {
    expect(colour('monk', 'theravada', 'top')).toBe(SKIN);
    const arms = bodyParts('monk', 'theravada').filter((p) => p.bones.some((b) => b.startsWith('foreArm')) && !p.bones.includes('chest'));
    const mats = arms.map((p) => p.mat);
    expect(mats).toContain('wrap');
    expect(mats).toContain('skin');
  });

  it('gives a woman in a chuba a striped apron, and a man none', () => {
    const woman = bodyParts('woman', 'chuba').filter((p) => p.name === 'apron');
    expect(woman.length).toBeGreaterThan(3);
    expect(new Set(woman.map((p) => p.mat)).size).toBeGreaterThan(2);
    expect(bodyParts('man', 'chuba').some((p) => p.name === 'apron')).toBe(false);
  });

  it('dresses a woman in temple white in a skirt and sabai, a man in trousers', () => {
    const woman = names(bodyParts('woman', 'white')), man = names(bodyParts('man', 'white'));
    expect(woman.has('skirt') && woman.has('shawl')).toBe(true);
    expect(man.has('pelvis') && !man.has('shawl')).toBe(true);
  });

  it('keeps every new dress inside the culling sphere in every pose', () => {
    const cases = [['woman', 'chuba'], ['woman', 'white'], ['man', 'jeans']] as const;
    const poses = [
      ['bow', 'tibetan-prostration'], ['bow', 'five-point'], ['bow', 'east-asian-bow'], ['kneel', undefined],
      ['run', undefined], ['crouchWalk', undefined], ['jump', undefined],
    ] as const;
    const v = new THREE.Vector3();
    for (const [who, dress] of cases) for (const [pose, style] of poses) {
      const a = new Avatar({ who, dress, skin: SKIN }), m = body(a);
      if (style) a.setBowStyle(style);
      a.setPose(pose);
      for (let t = 0; t < 6.5; t += 0.25) {
        for (let k = 0; k < 7.5; k++) a.update(1 / 30);
        a.root.updateMatrixWorld(true);
        m.skeleton.update();
        let reach = 0;
        for (let i = 0; i < m.geometry.attributes.position.count; i += 3) reach = Math.max(reach, m.getVertexPosition(i, v).distanceTo(m.boundingSphere!.center));
        expect(reach, `${who} in ${dress}, ${style ?? pose} at ${t}s`).toBeLessThan(m.boundingSphere!.radius);
      }
    }
  });
});

describe('changing clothes', () => {
  it('swaps the body and recolours it in place, keeping the pose', () => {
    const a = new Avatar();
    a.setPose('kneel');
    for (let f = 0; f < 30; f++) a.update(1 / 30);
    const m = body(a), material = m.material as THREE.Material;
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' };
    material.onBeforeCompile(shader as never, null as never);
    const palette = shader.uniforms.uPalette.value as THREE.Color[];

    a.setLook({ who: 'woman', dress: 'jeans', skin: SKIN });
    expect(m.material).toBe(material);
    expect(m.geometry).toBe(body(new Avatar({ who: 'woman', dress: 'jeans', skin: SKIN })).geometry);
    // the same colour objects the shader already holds, now in the new dress's colours
    expect(palette[PARTS.indexOf('lower')].getHex()).toBe(colour('woman', 'jeans', 'lower'));
    expect(a.currentPose).toBe('kneel');
    expect(a.look).toMatchObject({ who: 'woman', dress: 'jeans' });
  });
});
