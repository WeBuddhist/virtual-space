import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Avatar, BOW_SECONDS, DEFAULT_LOOK, PARTS, RIG, bodyParts, type AvatarView, type Piece } from '../src/avatar';

// The avatar fetches its motion-captured clips; hand it the real file so the tests cover
// the idle, walk and sitting motion visitors actually see.
vi.stubGlobal('fetch', async () => ({
  ok: true,
  json: async () => JSON.parse(readFileSync(new URL('../public/animations/mocap.json', import.meta.url), 'utf8')),
}));

const BONES = RIG.map(([n]) => n);
const body = (a: Avatar) => a.root.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
const mocapLoaded = () => new Promise((r) => setTimeout(r, 50));

/** play `clip` (a pose, or a bow style) from its start for `seconds`, then settle the skeleton */
function play(a: Avatar, pose: Parameters<Avatar['setPose']>[0], seconds: number, style?: Parameters<Avatar['setBowStyle']>[0]) {
  if (style) a.setBowStyle(style);
  a.setPose(pose);
  for (let t = 0; t < seconds - 1e-9; t += 1 / 30) a.update(1 / 30);
  a.root.updateMatrixWorld(true);
  body(a).skeleton.update();
}

/** where the vertices picked by `keep` (given part name and bind position) are in the current pose */
function posed(a: Avatar, keep: (part: (typeof PARTS)[number], bind: THREE.Vector3) => boolean) {
  const m = body(a), g = m.geometry, out: THREE.Vector3[] = [], bind = new THREE.Vector3();
  for (let i = 0; i < g.attributes.position.count; i++) {
    bind.fromBufferAttribute(g.attributes.position, i);
    if (keep(PARTS[g.attributes.part.getX(i)], bind)) out.push(m.getVertexPosition(i, new THREE.Vector3()));
  }
  return out;
}
const span = (pts: THREE.Vector3[], axis: 'x' | 'y' | 'z') => Math.max(...pts.map((p) => p[axis])) - Math.min(...pts.map((p) => p[axis]));

const parts = bodyParts();
const piece = (name: NonNullable<Piece['name']>) => parts.find((p) => p.name === name)!;
/** weight of each vertex of a piece on the named bones */
function weightOn(p: Piece, i: number, ...bones: string[]) {
  let w = 0;
  for (let k = 0; k < 4; k++) if (bones.includes(BONES[p.geo.attributes.skinIndex.getComponent(i, k)])) w += p.geo.attributes.skinWeight.getComponent(i, k);
  return w;
}
const at = (p: Piece, i: number) => new THREE.Vector3().fromBufferAttribute(p.geo.attributes.position, i);

beforeAll(async () => {
  new Avatar();
  await mocapLoaded();
});
/** an avatar that has swapped in the motion-captured idle, walk and sitting clips, as in the app */
async function withMocap() {
  const a = new Avatar();
  await mocapLoaded();
  const walk = (a as unknown as { actions: Map<string, THREE.AnimationAction> }).actions.get('walk')!;
  expect(walk.getClip().name).toBe('walkFormal');
  return a;
}

describe('the robe keeps its inside hidden', () => {
  const skirt = piece('skirt'), hem = piece('hem');
  const hemY = Math.min(...Array.from({ length: skirt.geo.attributes.position.count }, (_, i) => at(skirt, i).y));

  it('closes the skirt underneath, all the way to the middle', () => {
    const radii: number[] = [];
    for (let i = 0; i < hem.geo.attributes.position.count; i++) {
      const p = at(hem, i);
      expect(p.y).toBeCloseTo(hemY, 6);
      radii.push(Math.hypot(p.x, p.z));
    }
    expect(Math.min(...radii)).toBe(0);
  });

  it('joins the closing disc to the skirt with no seam, standing or lying', () => {
    const rim = new Map<string, number>();
    const key = (v: THREE.Vector3) => `${v.x.toFixed(5)},${v.z.toFixed(5)}`;
    for (let i = 0; i < hem.geo.attributes.position.count; i++) rim.set(key(at(hem, i)), i);
    let ring = 0;
    for (let i = 0; i < skirt.geo.attributes.position.count; i++) {
      const p = at(skirt, i);
      if (Math.abs(p.y - hemY) > 1e-6) continue;
      ring++;
      const j = rim.get(key(p));
      expect(j, 'a skirt hem vertex with no disc vertex on it').toBeDefined();
      // same bones, same weights: the two can never come apart in any pose
      for (const b of BONES) expect(weightOn(hem, j!, b)).toBeCloseTo(weightOn(skirt, i, b), 6);
      // and the same lying-down shape
      const a = new THREE.Vector3().fromBufferAttribute(skirt.geo.morphAttributes.position![0], i);
      const c = new THREE.Vector3().fromBufferAttribute(hem.geo.morphAttributes.position![0], j!);
      expect(a.distanceTo(c)).toBeLessThan(1e-6);
    }
    expect(ring).toBeGreaterThan(30);
  });

  it('ties the waistband to the hips alone, so a squat cannot peel it off the torso', () => {
    let band = 0;
    for (let i = 0; i < skirt.geo.attributes.position.count; i++) {
      if (at(skirt, i).y < 0.46) continue;
      band++;
      expect(weightOn(skirt, i, 'hips')).toBeCloseTo(1, 6);
    }
    expect(band).toBeGreaterThan(30);
  });

  it('still lets the skirt follow the legs lower down', () => {
    let followsLegs = 0;
    for (let i = 0; i < skirt.geo.attributes.position.count; i++) {
      if (at(skirt, i).y < 0.3 && weightOn(skirt, i, 'thighL', 'thighR', 'shinL', 'shinR') > 0.9) followsLegs++;
    }
    expect(followsLegs).toBeGreaterThan(100);
  });

  it.each(['torso', 'shawl'] as const)('keeps raised arms from dragging the %s in below the shoulder', (name) => {
    const p = piece(name);
    let low = 0;
    for (let i = 0; i < p.geo.attributes.position.count; i++) {
      if (at(p, i).y > 0.62) continue;
      low++;
      expect(weightOn(p, i, 'upperArmL', 'upperArmR')).toBe(0);
    }
    expect(low).toBeGreaterThan(100);
  });

  it('cuts the shawl along a clean diagonal, not a row of triangle tips', () => {
    const p = piece('shawl');
    const neck = Math.max(...Array.from({ length: p.geo.attributes.position.count }, (_, i) => at(p, i).y));
    const line = (x: number) => 0.47 + (x + 0.16) * 1.1;
    const tops = new Map<string, THREE.Vector3>();
    for (let i = 0; i < p.geo.attributes.position.count; i++) {
      const v = at(p, i);
      // nothing pokes above the fold
      expect(v.y).toBeLessThanOrEqual(Math.min(neck, line(v.x)) + 1e-4);
      const column = Math.atan2(v.x, v.z / 0.8).toFixed(3);
      if (!tops.has(column) || v.y > tops.get(column)!.y) tops.set(column, v);
    }
    expect(tops.size).toBe(48);
    // and every column of the cloth reaches it
    for (const v of tops.values()) expect(Math.abs(v.y - Math.min(neck, line(v.x)))).toBeLessThan(1e-3);
  });

  it('gives every vertex weights that add up to one', () => {
    for (const p of parts) {
      for (let i = 0; i < p.geo.attributes.position.count; i++) expect(weightOn(p, i, ...BONES)).toBeCloseTo(1, 5);
    }
  });
});

describe('the full prostration', () => {
  const lower = (part: string, bind: THREE.Vector3) => part === 'lower' && bind.y < 0.3;

  it('lays the skirt flat over the legs when he lies down', () => {
    const a = new Avatar();
    play(a, 'bow', 3.7, 'tibetan-prostration');
    expect(body(a).morphTargetInfluences![0]).toBeCloseTo(1, 3);
    const flat = posed(a, lower);
    // lying, the skirt's depth is how far it stands up off the floor
    expect(span(flat, 'y')).toBeLessThan(0.2);
    expect(Math.min(...flat.map((p) => p.y))).toBeGreaterThan(0);

    // the same pose with the skirt left as a rigid bell stands half as high again
    body(a).morphTargetInfluences![0] = 0;
    expect(span(posed(a, lower), 'y')).toBeGreaterThan(0.28);
  });

  it('keeps the skirt on the torso in the squat', () => {
    const a = new Avatar();
    play(a, 'bow', 2.2, 'tibetan-prostration');
    // the back of the waistband and the back of the shirt just above it stay together
    // (the monk's maroon there is the skirt's waistband and the shawl over it, as when both were one "robe" part)
    const backOf = (parts: string[], lo: number, hi: number) => posed(a, (p, b) => parts.includes(p) && b.y >= lo && b.y <= hi && b.z < -0.1 && Math.abs(b.x) < 0.04);
    const band = backOf(['lower', 'wrap'], 0.495, 0.5), shirt = backOf(['top'], 0.44, 0.5);
    expect(band.length).toBeGreaterThan(0);
    expect(shirt.length).toBeGreaterThan(0);
    const gap = Math.min(...band.flatMap((p) => shirt.map((q) => p.distanceTo(q))));
    expect(gap).toBeLessThan(0.03);
  });

  it('stands the skirt back up as he rises', () => {
    const a = new Avatar();
    play(a, 'bow', BOW_SECONDS['tibetan-prostration'] - 0.3, 'tibetan-prostration');
    expect(body(a).morphTargetInfluences![0]).toBe(0);
  });

  it.each([
    ['bow', 'five-point'], ['bow', 'east-asian-bow'], ['bow', 'standing-bow'],
    ['palms', undefined], ['kneel', undefined], ['beads', undefined], ['walk', undefined], ['idle', undefined],
    ['run', undefined], ['crouch', undefined], ['crouchWalk', undefined], ['jump', undefined],
  ] as const)('never flattens the skirt in %s %s', async (pose, style) => {
    const a = await withMocap();
    if (style) a.setBowStyle(style);
    a.setPose(pose === 'idle' ? 'walk' : pose);
    if (pose === 'idle') a.setPose('idle');
    for (let t = 0; t < 7; t += 1 / 30) {
      a.update(1 / 30);
      expect(body(a).morphTargetInfluences![0]).toBe(0);
    }
  });
});

describe('running (Shift) and crouching (C)', () => {
  /** the lowest point of each sole, left then right */
  const soles = (a: Avatar) => [1, -1].map((side) => Math.min(...posed(a, (part, b) => part === 'feet' && Math.sign(b.x) === side).map((p) => p.y)));
  /** step the clip on a frame at a time, recording the lower of the two soles */
  function lowestSole(a: Avatar, seconds: number) {
    const out: number[] = [];
    for (let t = 0; t < seconds; t += 1 / 30) {
      a.update(1 / 30);
      a.root.updateMatrixWorld(true);
      body(a).skeleton.update();
      out.push(Math.min(...soles(a)));
    }
    return out;
  }

  it('crouches a head lower, with both feet flat on the floor', () => {
    const a = new Avatar();
    play(a, 'idle', 1);
    const standing = a.headTop(new THREE.Vector3()).y;
    play(a, 'crouch', 1.5);
    expect(standing - a.headTop(new THREE.Vector3()).y).toBeGreaterThan(0.15);
    for (const y of soles(a)) expect(Math.abs(y)).toBeLessThan(0.02);
  });

  it('always has a foot down in the crouching walk, and never sinks one into the floor', () => {
    const a = new Avatar();
    play(a, 'crouchWalk', 1);
    for (const y of lowestSole(a, 2)) {
      expect(y).toBeGreaterThan(-0.025);
      expect(y).toBeLessThan(0.015);
    }
  });

  it('runs with a short flight, landing every step without sinking into the floor', () => {
    const a = new Avatar();
    play(a, 'run', 1);
    const ys = lowestSole(a, 2);
    expect(Math.min(...ys)).toBeGreaterThan(-0.03);
    // both feet off the floor at some point: that is what makes it a run
    expect(Math.max(...ys)).toBeGreaterThan(0.01);
    // and a foot comes down again within every step (a step is a quarter second)
    for (let i = 0; i + 8 <= ys.length; i++) expect(Math.min(...ys.slice(i, i + 8))).toBeLessThan(0.01);
  });
});

describe('one light mesh per avatar', () => {
  const a = new Avatar({ robe: 0x112233, shirt: 0x445566, skin: 0x778899 });
  const m = body(a);

  it('is a single skinned mesh with a single material', () => {
    const meshes: THREE.Object3D[] = [];
    a.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o); });
    expect(meshes).toEqual([m]);
    expect(Array.isArray(m.material)).toBe(false);
    expect(m.castShadow).toBe(true);
  });

  it('shares welded vertices instead of three per triangle', () => {
    const g = m.geometry;
    expect(g.index).not.toBeNull();
    expect(g.attributes.position.count).toBeLessThan(6000);
    expect(g.attributes.position.count * 4).toBeLessThan(g.index!.count);
    for (const name of ['position', 'normal', 'skinIndex', 'skinWeight', 'part']) expect(g.attributes[name], name).toBeDefined();
    expect(g.morphAttributes.position).toHaveLength(1);
  });

  it('shares one geometry between all avatars', () => {
    expect(body(new Avatar()).geometry).toBe(m.geometry);
  });

  it('tags every vertex with its part: the monk has skin, eyes, shirt, shawl, skirt and shoes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < m.geometry.attributes.part.count; i++) seen.add(PARTS[m.geometry.attributes.part.getX(i)]);
    expect([...seen].sort()).toEqual(['dark', 'feet', 'lower', 'skin', 'top', 'wrap']);
  });

  it('colours the parts from the look through the shader', () => {
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    (m.material as THREE.Material).onBeforeCompile(shader as never, null as never);
    const palette = (shader.uniforms.uPalette.value as THREE.Color[]).map((c) => c.getHex());
    const of = (p: (typeof PARTS)[number]) => palette[PARTS.indexOf(p)];
    expect(palette).toHaveLength(PARTS.length);
    // the robe colour covers the shawl and the skirt; the shirt colour the torso
    expect([of('skin'), of('wrap'), of('lower'), of('top'), of('dark')]).toEqual([0x778899, 0x112233, 0x112233, 0x445566, 0x241a16]);
    expect(shader.uniforms.uRough.value).toHaveLength(PARTS.length);
    expect(shader.fragmentShader).toContain(`uniform vec3 uPalette[${PARTS.length}]`);
    // if a three.js upgrade renames these chunks the avatar would silently turn white
    expect(shader.vertexShader).toContain('vPart = part;');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = uPalette[');
    expect(shader.fragmentShader).toContain('roughnessFactor = uRough[');
  });

  it('gives the default look its maroon, saffron and skin', () => {
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' };
    (body(new Avatar()).material as THREE.Material).onBeforeCompile(shader as never, null as never);
    const palette = (shader.uniforms.uPalette.value as THREE.Color[]).map((c) => c.getHex());
    expect(['skin', 'wrap', 'lower', 'top'].map((p) => palette[PARTS.indexOf(p as (typeof PARTS)[number])]))
      .toEqual([DEFAULT_LOOK.skin, 0x7a1f22, 0x7a1f22, 0xd9a12b]);
  });
});

describe('skipping avatars the camera cannot see', () => {
  // with the captured clips as in the app, and with the hand-made ones it falls back to
  it.each([true, false])('can be culled, by a sphere that holds every pose of every clip (mocap: %s)', async (mocap) => {
    const cases = [
      ['bow', 'tibetan-prostration'], ['bow', 'five-point'], ['bow', 'east-asian-bow'], ['bow', 'standing-bow'],
      ['palms', undefined], ['kneel', undefined], ['beads', undefined], ['walk', undefined],
      ['run', undefined], ['crouch', undefined], ['crouchWalk', undefined], ['jump', undefined],
    ] as const;
    for (const [pose, style] of cases) {
      const a = mocap ? await withMocap() : new Avatar(), m = body(a);
      expect(m.frustumCulled).toBe(true);
      const sphere = m.boundingSphere!;
      if (style) a.setBowStyle(style);
      a.setPose(pose);
      const v = new THREE.Vector3();
      for (let t = 0; t < 7; t += 0.25) {
        for (let k = 0; k < 7.5; k++) a.update(1 / 30);
        a.root.updateMatrixWorld(true);
        m.skeleton.update();
        let reach = 0;
        for (let i = 0; i < m.geometry.attributes.position.count; i += 3) reach = Math.max(reach, m.getVertexPosition(i, v).distanceTo(sphere.center));
        expect(reach, `${style ?? pose} at ${t}s`).toBeLessThan(sphere.radius);
      }
    }
  });
});

describe('animating less when nobody is looking', () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200);
  function view(eye: [number, number, number], target: [number, number, number]): AvatarView {
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return { frustum, eye: camera.position.clone() };
  }
  /** run one second at 60 fps; how many frames actually advanced the animation, and by how long in total */
  function second(a: Avatar, v?: AvatarView) {
    const mixer = (a as unknown as { mixer: THREE.AnimationMixer }).mixer;
    const spy = vi.spyOn(mixer, 'update');
    let seen = true;
    for (let f = 0; f < 60; f++) seen = a.update(1 / 60, v);
    const ticks = spy.mock.calls.length, played = spy.mock.calls.reduce((s, c) => s + c[0], 0);
    spy.mockRestore();
    return { ticks, played, seen };
  }
  const seated = () => {
    const a = new Avatar();
    a.setPose('kneel');
    a.root.updateMatrixWorld(true);
    for (let f = 0; f < 90; f++) a.update(1 / 60); // sit down and settle
    return a;
  };

  it('animates every frame without a view (the visitor\'s own avatar)', () => {
    expect(second(seated()).ticks).toBe(60);
  });

  it('animates a nearby avatar every frame', () => {
    const r = second(seated(), view([0, 1.5, 6], [0, 0.6, 0]));
    expect(r.seen).toBe(true);
    expect(r.ticks).toBe(60);
  });

  it('animates a still, distant avatar about eight times a second', () => {
    const r = second(seated(), view([0, 1.5, 20], [0, 0.6, 0]));
    expect(r.seen).toBe(true);
    expect(r.ticks).toBeGreaterThanOrEqual(7);
    expect(r.ticks).toBeLessThanOrEqual(9);
  });

  it('animates an avatar out of view about four times a second', () => {
    const r = second(seated(), view([0, 1.5, 6], [0, 1.5, 12]));
    expect(r.seen).toBe(false);
    expect(r.ticks).toBeGreaterThanOrEqual(3);
    expect(r.ticks).toBeLessThanOrEqual(5);
  });

  it('loses no animation time while ticking slowly', () => {
    const a = seated(), v = view([0, 1.5, 20], [0, 0.6, 0]);
    let played = 0;
    for (let s = 0; s < 4; s++) played += second(a, v).played;
    expect(played).toBeGreaterThan(3.8);
    expect(played).toBeLessThanOrEqual(4 + 0.25);
  });

  it('keeps a distant avatar smooth while it is bowing or walking', () => {
    const a = seated();
    a.setPose('bow');
    expect(second(a, view([0, 1.5, 20], [0, 0.6, 0])).ticks).toBe(60);
  });

  it('drops the shadow of an avatar too far away for it to show', () => {
    const a = seated();
    second(a, view([0, 1.5, 40], [0, 0.6, 0]));
    expect(body(a).castShadow).toBe(false);
    second(a, view([0, 1.5, 20], [0, 0.6, 0]));
    expect(body(a).castShadow).toBe(true);
  });

  it('knows when its silhouette is changing', () => {
    const a = new Avatar();
    expect(a.moving).toBe(false);
    a.setPose('kneel');
    expect(a.moving).toBe(true); // sitting down
    for (let f = 0; f < 90; f++) a.update(1 / 60);
    expect(a.moving).toBe(false); // seated
    for (const pose of ['walk', 'run', 'crouchWalk', 'bow', 'palms'] as const) {
      a.setPose(pose);
      for (let f = 0; f < 90; f++) a.update(1 / 60);
      expect(a.moving, pose).toBe(true);
    }
  });
});
