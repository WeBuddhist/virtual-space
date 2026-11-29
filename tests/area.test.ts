import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { attached, inArea, trimToArea } from '../src/kit/area';

// A phone's smaller area (kit/area.ts): what lies wholly outside it is removed before it is drawn.

const AREA = { x0: -10, x1: 10, z0: -10, z1: 10 };
const box = (x: number, z: number, size = 1) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial());
  m.position.set(x, 0, z);
  return m;
};

describe('inArea', () => {
  it('holds points inside, and within the margin round the edge', () => {
    expect(inArea(AREA, 0, 0)).toBe(true);
    expect(inArea(AREA, 13, 0)).toBe(false);
    expect(inArea(AREA, 13, 0, 4)).toBe(true);
    expect(inArea(undefined, 1e6, 1e6)).toBe(true); // a desktop: everywhere is in
  });
});

describe('trimming to the area', () => {
  it('removes what lies wholly outside and keeps what is in or straddles the edge', () => {
    const scene = new THREE.Scene();
    const root = new THREE.Group();
    const inside = box(0, 0), straddling = box(10.5, 0, 2), outside = box(40, 0), alsoOutside = box(0, -40);
    root.add(inside, straddling, outside, alsoOutside);
    scene.add(root);
    const stats = trimToArea([root], AREA, 0, () => false);
    expect(attached(inside, scene) && attached(straddling, scene)).toBe(true);
    expect(attached(outside, scene) || attached(alsoOutside, scene)).toBe(false);
    expect(stats.objects).toBe(2);
    expect(stats.triangles).toBe(24); // two boxes of 12
  });

  it('drops a group with nothing left inside, and a root wholly outside', () => {
    const scene = new THREE.Scene();
    const far = new THREE.Group();
    far.add(box(50, 50), box(52, 50));
    const near = new THREE.Group();
    near.add(box(0, 0), box(60, 0));
    scene.add(far, near);
    trimToArea([far, near], AREA, 0, () => false);
    expect(far.parent).toBeNull();
    expect(near.parent).toBe(scene);
    expect(near.children).toHaveLength(1);
  });

  it('keeps a child inside even when its parent mesh lies outside', () => {
    const scene = new THREE.Scene();
    const post = box(30, 0);
    const lamp = box(-30, 0); // offset back into the area by its parent
    post.add(lamp);
    scene.add(post);
    trimToArea([post], AREA, 0, () => false);
    expect(post.parent).toBe(scene);
  });

  it('spares what must stay wherever it is, and keeps empty markers', () => {
    const scene = new THREE.Scene();
    const seat = box(80, 0);
    seat.userData.cushion = 3;
    const marker = new THREE.Object3D();
    marker.position.set(90, 0, 0);
    scene.add(seat, marker);
    trimToArea([seat, marker], AREA, 0, (o) => o.userData.cushion !== undefined);
    expect(seat.parent).toBe(scene);
    expect(marker.parent).toBe(scene);
  });

  it('removes point and spot lights outside, never the sun', () => {
    const scene = new THREE.Scene();
    const lamp = new THREE.PointLight(0xffffff, 1, 10);
    lamp.position.set(0, 3, 0);
    const farLamp = new THREE.PointLight(0xffffff, 1, 10);
    farLamp.position.set(70, 3, 0);
    const flood = new THREE.SpotLight(0xffffff, 1);
    flood.position.set(0, 1, -70);
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.position.set(100, 100, 100);
    scene.add(lamp, farLamp, flood, sun);
    const stats = trimToArea([lamp, farLamp, flood, sun], AREA, 6, () => false);
    expect([lamp.parent, sun.parent]).toEqual([scene, scene]);
    expect([farLamp.parent, flood.parent]).toEqual([null, null]);
    expect(stats.lights).toBe(2);
  });

  it('keeps an instanced mesh with any instance inside, and drops one with all outside', () => {
    const scene = new THREE.Scene();
    const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshBasicMaterial();
    const spread = new THREE.InstancedMesh(geo, mat, 2);
    spread.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0));
    spread.setMatrixAt(1, new THREE.Matrix4().makeTranslation(90, 0, 0));
    const away = new THREE.InstancedMesh(geo, mat, 2);
    away.setMatrixAt(0, new THREE.Matrix4().makeTranslation(80, 0, 80));
    away.setMatrixAt(1, new THREE.Matrix4().makeTranslation(90, 0, 90));
    scene.add(spread, away);
    trimToArea([spread, away], AREA, 0, () => false);
    expect(spread.parent).toBe(scene);
    expect(away.parent).toBeNull();
  });
});
