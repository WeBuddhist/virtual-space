import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { std } from './kit/materials';
import { daylightAt, makeSky, makeStars } from './kit/sky';
import { templeClock } from './rooms/clock';
import type { Box2, Cushion, Site, SiteContext, TempleDef } from './rooms/types';
import { AREA_MARGIN, attached, inArea, trimToArea, type Trimmed } from './kit/area';
import { boardSpot } from './noticeboard';

export type { Box2, Cushion };

export interface World {
  scene: THREE.Scene;
  site: Site;
  /** the top-level objects the site added to the scene */
  siteRoots: THREE.Object3D[];
  floor: THREE.Object3D[];
  cushions: Cushion[];
  burner: THREE.Object3D;
  /** the notice boards of what is on: clicking one reads it (src/noticeboard.ts) */
  boards: THREE.Object3D[];
  colliders: Box2[];
  groundHeight(x: number, z: number): number;
  clampToBounds(p: THREE.Vector3): void;
  addIncense(): void;
  update(dt: number, now: Date): void;
  /** light the site as at a time of day (0…1), until the next update: the map is drawn at noon */
  lightAt(dayFraction: number): void;
  daylight: number;
  /** a phone's smaller area, when the site has one; undefined on a desktop */
  area?: Box2;
  /** drop what lies outside the small area (again after parts that load late are in); a no-op on a desktop */
  trim(): Trimmed;
}

/** shared environment (sky, sun, day/night, incense) around a temple's own site; `small` is a phone */
export function buildWorld(renderer: THREE.WebGLRenderer, temple: TempleDef, buildSite: (ctx: SiteContext) => Site, small = false): World {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.fog = new THREE.Fog(temple.sky?.fog ?? 0xd8d5c8, temple.sky?.fogNear ?? 30, temple.sky?.fogFar ?? 140);

  const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  const { sky, uniforms: skyU } = makeSky();
  scene.add(sky);
  const stars = makeStars();
  scene.add(stars);
  const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x4a4436, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  const before = new Set(scene.children);
  const site = buildSite({ scene, temple, rng, small, renderer });
  // what the site put in the scene: the static merge works within these only
  const siteRoots = scene.children.filter((o) => !before.has(o));
  // what visitors click stays its own mesh, free to be highlighted or changed
  for (const c of site.cushions) c.mesh.userData.noMerge = true;
  site.burner.object.userData.noMerge = true;
  const BURNER = site.burner.position;

  site.board ??= boardSpot(site);

  // ---- a phone's smaller area ----------------------------------------------
  const area = small ? site.area : undefined;
  if (area) {
    const b = site.bounds;
    site.bounds = { x0: Math.max(b.x0, area.x0), x1: Math.min(b.x1, area.x1), z0: Math.max(b.z0, area.z0), z1: Math.min(b.z1, area.z1) };
    // arrive just inside it, facing the way the site intended
    site.spawn.x = Math.min(site.bounds.x1 - 1, Math.max(site.bounds.x0 + 1, site.spawn.x));
    site.spawn.z = Math.min(site.bounds.z1 - 1, Math.max(site.bounds.z0 + 1, site.spawn.z));
    // the haze closes in, so the edge of what was built fades rather than ends
    const fog = scene.fog as THREE.Fog, across = Math.hypot(area.x1 - area.x0, area.z1 - area.z0);
    fog.near = Math.min(fog.near, across * 0.6);
    fog.far = Math.min(fog.far, across * 2.2);
    if (import.meta.env.DEV) {
      // what everyone shares must be inside, or a phone could never reach it
      const shared: [string, { x: number; z: number }][] = [
        ...site.cushions.map((c) => [`seat ${c.index}`, c.position] as [string, THREE.Vector3]),
        ...(site.shrines ?? []).map((s, i) => [`offering spot ${i}`, s.stand] as [string, THREE.Vector3]),
        ['burner', site.burner.stand], ['notice board', site.board!.at],
        ...(site.kora?.path ?? []).map((p, i) => [`kora point ${i}`, p] as [string, THREE.Vector3]),
      ];
      for (const [what, p] of shared) if (!inArea(area, p.x, p.z)) console.warn(`small area of ${temple.id} leaves out ${what} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
  }
  // seats and the burner stay wherever they are; so does whatever roams (deer), wherever it starts
  const keepAlways = (o: THREE.Object3D) => o.userData.cushion !== undefined || o === site.burner.object || o.userData.roams === true;
  function trim(): Trimmed {
    if (!area) return { objects: 0, lights: 0, triangles: 0 };
    const stats = trimToArea(siteRoots.filter((o) => attached(o, scene)), area, AREA_MARGIN, keepAlways);
    // nothing removed may come back through the merge or be clicked
    for (const list of [siteRoots, site.floor]) {
      const kept = list.filter((o) => attached(o, scene));
      list.splice(0, list.length, ...kept);
    }
    return stats;
  }
  // before anything is drawn, so nothing left out is ever uploaded to the GPU
  if (area) trim();

  // incense sticks + smoke over the site's burner
  const sticks: { mesh: THREE.Group; born: number }[] = [];
  const smokeTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTex, color: 0xd9d6cf, transparent: true, depthWrite: false, opacity: 0.35 });
  const smoke: THREE.Sprite[] = [];
  for (let i = 0; i < 24; i++) {
    const sp = new THREE.Sprite(smokeMat.clone());
    sp.visible = false;
    sp.userData.t = i / 24;
    scene.add(sp);
    smoke.push(sp);
  }
  function addIncense() {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 6), std(0x8a3b2a));
    stick.position.y = 0.22;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a1a }));
    ember.position.y = 0.45;
    g.add(stick, ember);
    g.position.set(BURNER.x + (Math.random() - 0.5) * 0.4, BURNER.y + 0.68, BURNER.z + (Math.random() - 0.5) * 0.4);
    g.rotation.z = (Math.random() - 0.5) * 0.15;
    scene.add(g);
    sticks.push({ mesh: g, born: performance.now() });
  }

  function clampToBounds(p: THREE.Vector3) {
    const b = site.bounds;
    p.x = Math.min(b.x1, Math.max(b.x0, p.x));
    p.z = Math.min(b.z1, Math.max(b.z0, p.z));
  }

  const dayTop = new THREE.Color(temple.sky?.dayTop ?? 0x86b0d8), dayBottom = new THREE.Color(temple.sky?.dayBottom ?? 0xe9e4d4);
  const nightTop = new THREE.Color(0x070b18), nightBottom = new THREE.Color(0x1c2233);
  const dayFog = new THREE.Color(temple.sky?.fog ?? 0xd8d5c8), nightFog = new THREE.Color(0x121725);
  let elapsed = 0;

  /** sky, sun, haze and fill for a time of day (0…1 of a day); returns the daylight, 0…1 */
  function light(dayFraction: number) {
    const day = daylightAt(dayFraction);
    world.daylight = day;
    skyU.top.value.copy(nightTop).lerp(dayTop, day);
    skyU.bottom.value.copy(nightBottom).lerp(dayBottom, day);
    (scene.fog as THREE.Fog).color.copy(nightFog).lerp(dayFog, day);
    (stars.material as THREE.PointsMaterial).opacity = (1 - day) * 0.9;
    const sunAngle = (dayFraction - 0.25) * Math.PI * 2;
    sun.position.set(Math.cos(sunAngle) * -30, Math.max(6, Math.sin(sunAngle) * 40), 18);
    sun.intensity = 0.25 + day * 2.1;
    sun.color.setHex(day > 0.5 ? 0xfff1d8 : 0x9fb0d8);
    hemi.intensity = 0.25 + day * 0.95;
    scene.environmentIntensity = 0.2 + day * 0.4;
    return day;
  }

  const world: World = {
    scene, site, siteRoots,
    floor: site.floor, cushions: site.cushions, burner: site.burner.object, boards: [], colliders: site.colliders,
    groundHeight: (x, z) => site.groundHeight(x, z),
    clampToBounds, addIncense,
    daylight: 1,
    area, trim,
    lightAt(dayFraction) {
      site.update(0, 1 - light(dayFraction), elapsed);
    },
    update(dt, now) {
      elapsed += dt;
      const day = light(templeClock(temple, now).dayFraction);
      site.update(dt, 1 - day, elapsed);

      // incense burns for three minutes
      const life = 180_000;
      for (let i = sticks.length - 1; i >= 0; i--) {
        const age = performance.now() - sticks[i].born;
        if (age > life) {
          scene.remove(sticks[i].mesh);
          sticks.splice(i, 1);
        } else {
          sticks[i].mesh.scale.y = 1 - (age / life) * 0.6;
        }
      }
      const burning = sticks.length > 0;
      for (const sp of smoke) {
        sp.visible = burning;
        if (!burning) continue;
        sp.userData.t = (sp.userData.t + dt * 0.12) % 1;
        const t = sp.userData.t;
        sp.position.set(BURNER.x + Math.sin(t * 9 + elapsed) * 0.12 * t, BURNER.y + 1.1 + t * 2.4, BURNER.z + Math.cos(t * 7) * 0.08 * t);
        sp.scale.setScalar(0.15 + t * 0.7);
        sp.material.opacity = 0.35 * (1 - t) * Math.min(1, sticks.length / 2 + 0.5);
      }
    },
  };
  return world;
}

