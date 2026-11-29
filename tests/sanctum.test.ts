import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LINING_INSET, buildSanctumInterior, sanctumLight } from '../src/rooms/sites/bodhgaya/sanctum';
import { PORCH, SANCTUM, TEMPLE } from '../src/rooms/sites/bodhgaya/tower';

const DOOR_X = TEMPLE.x1;
const room = buildSanctumInterior(SANCTUM, DOOR_X, PORCH);
room.updateMatrixWorld(true);
const meshes = room.children as THREE.Mesh[];

describe('the sanctum reads as a room', () => {
  it('is sealed: from where a visitor sits, every line of sight ends on the lining or leaves by the door', () => {
    const eye = new THREE.Vector3(SANCTUM.x0 + 4.4, 1.2, 0);
    const ray = new THREE.Raycaster();
    const dir = new THREE.Vector3();
    let hits = 0, throughDoor = 0;
    const leaks: string[] = [];
    for (let i = 0; i < 4000; i++) {
      // an even spread over the upper hemisphere (the floor is the courtyard's own paving)
      const y = (i + 0.5) / 4000, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
      ray.set(eye, dir);
      if (ray.intersectObjects(meshes).length) { hits++; continue; }
      // nothing hit: it must be looking out through the outer doorway
      const t = (DOOR_X - eye.x) / dir.x;
      const out = eye.clone().addScaledVector(dir, t);
      if (dir.x > 0 && Math.abs(out.z) < SANCTUM.door && out.y < SANCTUM.doorH) throughDoor++;
      else leaks.push(dir.toArray().map((v) => v.toFixed(2)).join(','));
    }
    expect(leaks).toEqual([]);
    expect(hits).toBeGreaterThan(3500);
    expect(throughDoor).toBeGreaterThan(0);
  });

  it('stands a hand\'s width inside the masonry, so the tower never shows through it', () => {
    const v = new THREE.Vector3();
    let inner = 0;
    for (const m of meshes) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        if (v.x > SANCTUM.x1 - LINING_INSET + 1e-6) continue; // the passage, checked below
        inner++;
        expect(v.x).toBeGreaterThanOrEqual(SANCTUM.x0 + LINING_INSET - 1e-6);
        expect(Math.abs(v.z)).toBeLessThanOrEqual(SANCTUM.halfW - LINING_INSET + 1e-6);
        expect(v.y).toBeLessThanOrEqual(SANCTUM.ceiling - LINING_INSET + 1e-6);
      }
    }
    expect(inner).toBeGreaterThan(1000);
  });

  it('lines the passage inside its walls and under its lintel', () => {
    const ray = new THREE.Raycaster();
    const mid = new THREE.Vector3((SANCTUM.x1 + DOOR_X) / 2, 1.4, 0);
    for (const [dir, limit] of [[new THREE.Vector3(0, 0, 1), SANCTUM.door], [new THREE.Vector3(0, 0, -1), SANCTUM.door], [new THREE.Vector3(0, 1, 0), SANCTUM.doorH - 1.4]] as const) {
      ray.set(mid, dir);
      const hit = ray.intersectObjects(meshes)[0];
      expect(hit).toBeDefined();
      expect(hit.distance).toBeLessThan(limit);
      expect(hit.distance).toBeGreaterThan(limit - 0.1);
    }
  });

  it('lines the porch too, inside its side walls and under its soffit', () => {
    const ray = new THREE.Raycaster();
    for (const x of [DOOR_X + 0.3, (DOOR_X + PORCH.x1) / 2, PORCH.x1 - 0.3]) {
      const from = new THREE.Vector3(x, 1.4, 0);
      for (const [dir, limit] of [[new THREE.Vector3(0, 0, 1), PORCH.halfW], [new THREE.Vector3(0, 0, -1), PORCH.halfW], [new THREE.Vector3(0, 1, 0), PORCH.height - 1.4]] as const) {
        ray.set(from, dir);
        const hit = ray.intersectObjects(meshes)[0];
        expect(hit, `porch at x=${x}`).toBeDefined();
        expect(hit.distance).toBeLessThan(limit);
        expect(hit.distance).toBeGreaterThan(limit - 0.1);
      }
    }
  });

  it('lights the porch as daylight, brighter than the passage behind it', () => {
    const at = (x: number) => sanctumLight(new THREE.Vector3(x, 1, 1), SANCTUM, DOOR_X, PORCH.x1).day;
    expect(at(PORCH.x1 - 0.1)).toBeGreaterThan(at(DOOR_X - 0.1));
    expect(at(DOOR_X - 0.1)).toBeGreaterThan(at(SANCTUM.x1 + 0.5));
    expect(at(PORCH.x1 - 0.1)).toBeGreaterThan(0.9);
  });

  it('paints its own light, so it is the same room at noon and at midnight', () => {
    for (const m of meshes) {
      const mat = m.material as THREE.MeshBasicMaterial;
      expect(mat.isMeshBasicMaterial).toBe(true);
      expect(mat.vertexColors).toBe(true);
      expect(m.geometry.attributes.color).toBeDefined();
    }
  });

  it('is never blank at eye level, and fades to soot under the ceiling', () => {
    const v = new THREE.Vector3();
    const low: number[] = [], high: number[] = [];
    for (const m of meshes) {
      const p = m.geometry.attributes.position, c = m.geometry.attributes.color;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const brightest = Math.max(c.getX(i), c.getY(i), c.getZ(i));
        if (v.y < 2) low.push(brightest);
        if (v.y > SANCTUM.ceiling - 0.8) high.push(brightest);
      }
    }
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    expect(Math.min(...low)).toBeGreaterThan(0.35);
    expect(mean(high)).toBeLessThan(0.15);
    expect(mean(low)).toBeGreaterThan(mean(high) * 5);
  });

  it('is warmest by the candles and lighter toward the open door', () => {
    const at = (x: number, y: number, z: number) => sanctumLight(new THREE.Vector3(x, y, z), SANCTUM, DOOR_X);
    const byCandles = at(SANCTUM.x0 + 2.4, 1, 2.9), farCorner = at(SANCTUM.x1 - 0.2, 1, 2.9);
    expect(byCandles.glow).toBeGreaterThan(farCorner.glow * 1.5);
    expect(at(-6, 1, 3).soot).toBeGreaterThan(at(-6, 6.5, 3).soot * 4);
    expect(at(DOOR_X - 0.2, 1, 0.9).day).toBeGreaterThan(at(SANCTUM.x1 + 0.3, 1, 0.9).day);
    expect(at(-6, 1, 3).day).toBe(0);
  });
});

describe('nothing makes the renderer draw the site twice', () => {
  // One material with transmission anywhere in view adds a second full render of every
  // opaque object, every frame. Two crystal props did that to the whole of Bodh Gaya.
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.ts')) files.push(path);
    }
  };
  walk(new URL('../src', import.meta.url).pathname);

  it('uses no transmissive materials', () => {
    const offenders = files.filter((f) => /\btransmission\s*[:=]\s*(?!0\b)[\d.]/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
