import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boardSpot, wrap } from '../src/noticeboard';

// where each temple's visitors arrive, and the smaller area a phone gets (src/rooms/sites)
const SITES = {
  bodhgaya: { spawn: new THREE.Vector3(46, 0, 0), spawnYaw: -Math.PI / 2, area: { x0: -36, x1: 28, z0: -16, z1: 28 } },
  tibetan: { spawn: new THREE.Vector3(0, 0, -36), spawnYaw: 0, area: { x0: -20, x1: 20, z0: -18, z1: 28 } },
  theravada: { spawn: new THREE.Vector3(-26, 0, 0), spawnYaw: Math.PI / 2, area: { x0: -20, x1: 70, z0: -16, z1: 22 } },
  mahayana: { spawn: new THREE.Vector3(2.5, 0, 62), spawnYaw: Math.PI, area: { x0: -24, x1: 24, z0: -24, z1: 58 } },
  ushnisha: { spawn: new THREE.Vector3(0, 0, -16), spawnYaw: 0, area: { x0: -14, x1: 14, z0: -20, z1: 12 } },
};
const inside = (p: { x: number; z: number }, a: { x0: number; x1: number; z0: number; z1: number }, margin: number) =>
  p.x >= a.x0 + margin && p.x <= a.x1 - margin && p.z >= a.z0 + margin && p.z <= a.z1 - margin;

describe('where the notice board stands', () => {
  for (const [id, site] of Object.entries(SITES)) {
    it(`stands where every visitor can reach it, phones too, at ${id}`, () => {
      const { at, yaw } = boardSpot(site);
      expect(inside(at, site.area, 2)).toBe(true);
      // and where its reader stands, 1.55 m before its face
      const stand = at.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(1.55));
      expect(inside(stand, site.area, 0.5)).toBe(true);
    });
  }

  it('faces where visitors arrive, a few steps ahead of them and to their right', () => {
    const site = { spawn: new THREE.Vector3(0, 0, 0), spawnYaw: 0 };
    const { at, yaw } = boardSpot(site);
    // facing +z, a visitor's right is −x
    expect(at.x).toBeCloseTo(-3);
    expect(at.z).toBeCloseTo(4);
    const face = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    expect(face.dot(at.clone().negate().normalize())).toBeCloseTo(1);
  });
});

describe('writing on the board', () => {
  // ten pixels a character
  const c = { measureText: (s: string) => ({ width: s.length * 10 }) as TextMetrics };
  it('breaks between words', () => {
    expect(wrap(c, 'Act of kindness every day', 120, 3)).toEqual(['Act of', 'kindness', 'every day']);
  });
  it('cuts the last line short when there is too much', () => {
    expect(wrap(c, 'one two three four five six', 90, 2)).toEqual(['one two', 'three…']);
  });
  it('breaks Tibetan between syllables, and anything too long anywhere', () => {
    expect(wrap(c, 'བཀའ་འགྱུར་སྨོན་ལམ།', 60, 4)).toEqual(['བཀའ་', 'འགྱུར་', 'སྨོན་', 'ལམ།']);
    expect(wrap(c, 'abcdefghijkl', 50, 4)).toEqual(['abcde', 'fghij', 'kl']);
  });
});
