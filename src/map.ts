import * as THREE from 'three';
import type { Box2, Cushion, OfferingSpot } from './rooms/types';
import type { World } from './world';
import { pick, t } from './i18n';

// The map: the whole site (on a phone, its smaller area) seen from straight above, drawn
// once in daylight the first time it opens, with what visitors can do and where laid over it:
// seats, offering places, the incense burner, the circumambulation path, named places, you
// and everyone else in the room. A tap on a place goes there; elsewhere, walks to that spot.

/** what a tap on the map asks for */
export type MapAction =
  | { kind: 'seat'; seat: Cushion }
  | { kind: 'offering'; spot: OfferingSpot }
  | { kind: 'burner' }
  | { kind: 'kora' }
  | { kind: 'board' }
  | { kind: 'walk'; to: THREE.Vector3 };

export interface MapOptions {
  dialog: HTMLDialogElement;
  world: World;
  renderer: THREE.WebGLRenderer;
  /** avatars left out of the picture: their dots show where they are instead */
  avatars(): THREE.Object3D[];
  onAction(a: MapAction): void;
}

/** where someone is: x, z and the way they face (a dot, or for you an arrow) */
export interface Dot { x: number; z: number; yaw?: number }

const SVG = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
};

/** the site from straight above, lit at noon without haze, as an image URL */
function picture(o: MapOptions, b: Box2, longSide: number) {
  const { renderer, world } = o, scene = world.scene;
  const w = b.x1 - b.x0, d = b.z1 - b.z0;
  const W = Math.round(w >= d ? longSide : longSide * (w / d)), H = Math.round(w >= d ? longSide * (d / w) : longSide);
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 1, 400);
  // north (−z) up and east (+x) to the right, as the map's markers are laid out
  cam.position.set((b.x0 + b.x1) / 2, 200, (b.z0 + b.z1) / 2);
  cam.up.set(0, 0, -1);
  cam.lookAt((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
  cam.updateMatrixWorld();
  const target = new THREE.WebGLRenderTarget(W, H);
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const fog = scene.fog, hidden = o.avatars().filter((a) => a.visible), before = renderer.getRenderTarget();
  const px = new Uint8Array(W * H * 4);
  try {
    // noon first (it tints the haze), then no haze for the picture itself
    world.lightAt(0.5); // the next frame puts back the temple's own hour
    // the sun's shadows redrawn for noon (its map otherwise keeps the hour's long shadows)
    scene.traverse((l) => { if ((l as THREE.DirectionalLight).isDirectionalLight && l.castShadow) (l as THREE.DirectionalLight).shadow.needsUpdate = true; });
    scene.fog = null;
    hidden.forEach((a) => { a.visible = false; });
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, px);
  } catch (e) {
    console.warn('map picture', e);
  } finally {
    renderer.setRenderTarget(before);
    scene.fog = fog;
    hidden.forEach((a) => { a.visible = true; });
    target.dispose();
  }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, img = g.createImageData(W, H);
  // rows come off the GPU bottom-up
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.86);
}

export function siteMap(o: MapOptions) {
  const site = o.world.site;
  // the site's walkable bounds (a phone's smaller area there) and a little beyond
  const b0 = site.bounds;
  const b: Box2 = { x0: b0.x0 - 3, x1: b0.x1 + 3, z0: b0.z0 - 3, z1: b0.z1 + 3 };
  const w = b.x1 - b.x0, d = b.z1 - b.z0, u = Math.max(w, d) / 100; // one map unit: 1% of its size
  const frame = o.dialog.querySelector<HTMLElement>('.map-frame')!;
  const img = frame.querySelector('img')!;
  const svg = frame.querySelector('svg')!;
  // the site's own proportions, and never taller than two thirds of the screen
  frame.style.aspectRatio = `${w} / ${d}`;
  frame.style.width = `min(100%, ${((64 * w) / d).toFixed(1)}vh)`;
  svg.setAttribute('viewBox', `${b.x0} ${b.z0} ${w} ${d}`);
  let drawn = false;
  const inside = (p: { x: number; z: number }) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;

  // ---- what visitors can do, and where ----
  const marks = el('g', { class: 'marks' }, svg);
  if (site.kora) {
    const path = site.kora.path;
    const pts = [...path, path[0]].map((p) => `${p.x},${p.z}`).join(' ');
    const kora = el('g', { class: 'm-kora', 'data-act': 'kora' }, marks);
    el('title', {}, kora).textContent = t('mapKora');
    el('polyline', { points: pts, class: 'hit', 'stroke-width': 3 * u }, kora);
    // a dark edge under the gold, so the path reads on pale stone and dark lawn alike
    el('polyline', { points: pts, class: 'edge', 'stroke-width': 0.9 * u }, kora);
    el('polyline', { points: pts, class: 'line', 'stroke-width': 0.5 * u, 'stroke-dasharray': `${1.4 * u} ${0.9 * u}` }, kora);
    // arrows every so often, the way round to walk (clockwise, the shrine on the right)
    let since = 0;
    for (let i = 0; i < path.length; i++) {
      const a = path[i], c = path[(i + 1) % path.length];
      since += Math.hypot(c.x - a.x, c.z - a.z);
      if (since < 9 * u) continue;
      since = 0;
      const deg = (Math.atan2(c.z - a.z, c.x - a.x) * 180) / Math.PI;
      el('path', { d: `M ${-u} ${-0.9 * u} L ${u} 0 L ${-u} ${0.9 * u} Z`, class: 'arrow', transform: `translate(${(a.x + c.x) / 2} ${(a.z + c.z) / 2}) rotate(${deg})` }, kora);
    }
  }
  site.cushions.forEach((c, i) => {
    if (!inside(c.position)) return;
    const g = el('g', { class: 'm-seat', 'data-act': 'seat', 'data-i': i }, marks);
    el('title', {}, g).textContent = t('mapSeat');
    el('circle', { cx: c.position.x, cy: c.position.z, r: 0.85 * u }, g);
  });
  (site.shrines ?? []).forEach((s, i) => {
    if (!inside(s.stand)) return;
    const g = el('g', { class: 'm-offer', 'data-act': 'offering', 'data-i': i, transform: `translate(${s.shower.x} ${s.shower.z})` }, marks);
    el('title', {}, g).textContent = t('mapOffer');
    el('circle', { r: 1.5 * u }, g);
    // a small four-petalled flower on the disc, the disc's colour showing round it
    for (let k = 0; k < 4; k++) el('ellipse', { rx: 0.26 * u, ry: 0.46 * u, cy: -0.4 * u, class: 'petal', transform: `rotate(${k * 90 + 45})` }, g);
  });
  {
    const p = site.burner.position;
    const g = el('g', { class: 'm-burner', 'data-act': 'burner', transform: `translate(${p.x} ${p.z})` }, marks);
    el('title', {}, g).textContent = t('mapBurner');
    el('circle', { r: 1.5 * u }, g);
    el('path', { class: 'flame', d: `M 0 ${-0.75 * u} C ${0.48 * u} ${-0.1 * u} ${0.36 * u} ${0.55 * u} 0 ${0.55 * u} C ${-0.36 * u} ${0.55 * u} ${-0.48 * u} ${-0.1 * u} 0 ${-0.75 * u} Z` }, g);
  }
  if (site.board && inside(site.board.at)) {
    // the notice board: a little board on its posts
    const p = site.board.at;
    const g = el('g', { class: 'm-board', 'data-act': 'board', transform: `translate(${p.x} ${p.z})` }, marks);
    el('title', {}, g).textContent = t('mapBoard');
    el('circle', { r: 1.5 * u }, g);
    el('rect', { class: 'sign', x: -0.75 * u, y: -0.6 * u, width: 1.5 * u, height: 0.95 * u, rx: 0.12 * u }, g);
    el('path', { class: 'sign', d: `M ${-0.45 * u} ${0.35 * u} V ${0.8 * u} M ${0.45 * u} ${0.35 * u} V ${0.8 * u}` }, g);
  }
  const labels = el('g', { class: 'labels' }, svg);
  for (const l of site.landmarks ?? []) {
    if (!inside(l.at)) continue;
    const g = el('g', { class: 'm-place', 'data-act': 'walk', 'data-x': l.at.x, 'data-z': l.at.z }, labels);
    el('circle', { cx: l.at.x, cy: l.at.z, r: 0.45 * u }, g);
    // near an edge, a label runs inward from its point instead of off the map
    const anchor = l.at.x > b.x1 - 14 * u ? 'end' : l.at.x < b.x0 + 14 * u ? 'start' : 'middle';
    const ty = Math.max(l.at.z - 1.1 * u, b.z0 + 2.6 * u);
    el('text', { x: l.at.x, y: ty, 'font-size': 2.3 * u, 'stroke-width': 0.5 * u, style: `text-anchor:${anchor}` }, g);
  }
  // ---- who is where ----
  const people = el('g', { class: 'people' }, svg);
  const others = el('g', { class: 'm-others' }, people);
  const you = el('g', { class: 'm-you' }, people);
  el('circle', { r: 1.25 * u }, you);
  el('path', { d: `M 0 ${-2.4 * u} L ${0.9 * u} ${-0.9 * u} L ${-0.9 * u} ${-0.9 * u} Z` }, you);

  function names() {
    const places = (site.landmarks ?? []).filter((l) => inside(l.at));
    labels.querySelectorAll('text').forEach((tx, i) => { tx.textContent = pick(places[i].name); });
  }

  /** where you and the others are now */
  function refresh(me: Dot, them: Dot[]) {
    // yaw 0 faces +z (down the map); the arrow is drawn pointing up (−z)
    you.setAttribute('transform', `translate(${me.x} ${me.z}) rotate(${180 - ((me.yaw ?? 0) * 180) / Math.PI})`);
    while (others.childElementCount > them.length) others.lastElementChild!.remove();
    while (others.childElementCount < them.length) el('circle', { r: 0.8 * u }, others);
    them.forEach((p, i) => { others.children[i].setAttribute('cx', String(p.x)); others.children[i].setAttribute('cy', String(p.z)); });
  }

  // a tap: on a place, its action; anywhere else on the ground, walk there
  svg.addEventListener('click', (e) => {
    const hit = (e.target as Element).closest<SVGElement>('[data-act]');
    let a: MapAction | null = null;
    if (hit) {
      const i = Number(hit.dataset.i);
      const act = hit.dataset.act;
      if (act === 'seat') a = { kind: 'seat', seat: site.cushions[i] };
      else if (act === 'offering') a = { kind: 'offering', spot: site.shrines![i] };
      else if (act === 'burner') a = { kind: 'burner' };
      else if (act === 'kora') a = { kind: 'kora' };
      else if (act === 'board') a = { kind: 'board' };
      else a = { kind: 'walk', to: new THREE.Vector3(Number(hit.dataset.x), 0, Number(hit.dataset.z)) };
    } else {
      const m = svg.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      a = { kind: 'walk', to: new THREE.Vector3(p.x, 0, p.y) };
    }
    o.dialog.close();
    o.onAction(a);
  });

  return {
    get open() { return o.dialog.open; },
    refresh,
    /** draw the picture the first time, then show the map */
    show(me: Dot, them: Dot[]) {
      if (!drawn) {
        drawn = true;
        img.src = picture(o, b, matchMedia('(pointer: coarse)').matches ? 1100 : 1600);
      }
      names();
      refresh(me, them);
      o.dialog.showModal();
    },
    /** the language changed */
    relabel: names,
  };
}
