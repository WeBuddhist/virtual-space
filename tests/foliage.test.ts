import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { canopy, type LeafKind } from '../src/kit/foliage';

// the Bodhi leaf photograph loads through the DOM; the tests only need a texture object
vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());

const rng = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const clusters = [
  { center: new THREE.Vector3(0, 8, 0), radius: 3, count: 1000 },
  { center: new THREE.Vector3(5, 9, 2), radius: 2, count: 403 },
];
const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

function area(g: THREE.BufferGeometry) {
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let sum = 0;
  for (let t = 0; t < triangles(g); t++) {
    const i = (k: number) => (g.index ? g.index.getX(t * 3 + k) : t * 3 + k);
    a.fromBufferAttribute(p, i(0)); b.fromBufferAttribute(p, i(1)); c.fromBufferAttribute(p, i(2));
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
}

describe.each<LeafKind>(['peepal', 'mango'])('%s canopy shadows', (kind) => {
  const { mesh } = canopy(clusters, kind, rng(), { size: 1.4 });
  const shade = mesh.children[0] as THREE.InstancedMesh;

  it('keeps every leaf in view but out of the shadow pass', () => {
    expect(mesh.count).toBe(1403);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(true);
  });

  it('casts shade from a quarter as many blades', () => {
    expect(mesh.children).toHaveLength(1);
    expect(shade.isInstancedMesh).toBe(true);
    expect(shade.count).toBe(Math.ceil(1403 / 4));
    expect(shade.castShadow).toBe(true);
  });

  it('draws the shade blades into the shadow map only', () => {
    const mat = shade.material as THREE.MeshBasicMaterial;
    expect(mat.colorWrite).toBe(false);
    expect(mat.depthWrite).toBe(false);
    // flat blades face every way: one-sided, half of them would cast nothing
    expect(mat.side).toBe(THREE.DoubleSide);
  });

  it('cuts shadow-pass triangles by more than ten times', () => {
    const before = triangles(mesh.geometry) * mesh.count;
    const after = triangles(shade.geometry) * shade.count;
    expect(triangles(shade.geometry)).toBeLessThanOrEqual(4);
    expect(after * 10).toBeLessThan(before);
  });

  it('puts each shade blade exactly where a real leaf is', () => {
    const a = new THREE.Matrix4(), b = new THREE.Matrix4();
    for (let i = 0; i < shade.count; i++) {
      mesh.getMatrixAt(i * 4, a);
      shade.getMatrixAt(i, b);
      expect(b.elements).toEqual(a.elements);
    }
  });

  it('throws about as much shade as the leaves did', () => {
    // same instance scales on both, so the blade areas alone give the ratio
    const ratio = (area(shade.geometry) * shade.count) / (area(mesh.geometry) * mesh.count);
    expect(ratio).toBeGreaterThan(0.6);
    expect(ratio).toBeLessThan(1.5);
  });
});
