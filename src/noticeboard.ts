import * as THREE from 'three';
import type { Box2, Site } from './rooms/types';

// The notice board of what is on, one at each temple, standing in the open on the way in: a
// painted board under a small roof, its face a canvas the events are written on (titles and
// when, the ones held here first). A green lamp on its roof glows while something is live
// (green means live throughout the page, as in style.css).
// Clicking any part of it walks there and opens the sheet with the whole of each event.

/** the face, in metres, and how high its lower edge stands */
const W = 1.7, H = 1.15, FOOT = 0.78;
/** the canvas behind the face: about 600 pixels to the metre */
const CW = 1024, CH = Math.round((CW * H) / W);
/** how far in front of the face a reader stands */
const READ_AT = 1.55;
/** how many events the board itself lists; its sheet has the rest */
export const BOARD_LINES = 2;

export interface BoardLine {
  title: string;
  /** "Live now", "Today 18:00", "Sat 5 Dec"… */
  when: string;
  live: boolean;
  /** held at this temple */
  here: boolean;
}

export interface BoardText {
  heading: string;
  /** shown when nothing is listed */
  empty: string;
  /** "Tap to read", "+3 more · Tap to read" */
  footer: string;
  lines: BoardLine[];
}

const SANS = `-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Tibetan", "Microsoft Himalaya", sans-serif`;

export class NoticeBoard {
  readonly group = new THREE.Group();
  /** where a reader stands, and the yaw they face (toward the board) */
  readonly stand: THREE.Vector3;
  readonly readYaw: number;
  /** the ground it stands on, which walking avoids */
  readonly collider: Box2;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private readonly faceMat: THREE.MeshStandardMaterial;
  private readonly lampMat: THREE.MeshStandardMaterial;
  private readonly lamp: THREE.Mesh;
  private live = false;

  constructor(spot: { at: THREE.Vector3; yaw: number }, groundHeight: (x: number, z: number) => number) {
    const g = this.group;
    g.position.set(spot.at.x, groundHeight(spot.at.x, spot.at.z), spot.at.z);
    g.rotation.y = spot.yaw;
    // what a click on any part of it means; drawn on its own, never merged (its face changes)
    g.userData.noMerge = true;

    this.canvas.width = CW;
    this.canvas.height = CH;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    // at night the paper catches the lamp light a little, so it can still be read
    this.faceMat = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.92, emissive: 0xffffff, emissiveMap: this.texture, emissiveIntensity: 0.06 });

    const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.85 });
    const paint = new THREE.MeshStandardMaterial({ color: 0x6e1d1b, roughness: 0.7 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x2f4a3c, roughness: 0.75 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a347, roughness: 0.35, metalness: 0.7 });
    const top = FOOT + H;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // two posts sunk in the ground, the board between them, a gold rail along its top and foot
    const postH = top + 0.34;
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.11, postH, 0.11), wood, s * (W / 2 + 0.1), postH / 2, 0);
    add(new THREE.BoxGeometry(W + 0.12, H + 0.12, 0.06), paint, 0, FOOT + H / 2, -0.01);
    for (const y of [FOOT - 0.05, top + 0.05]) add(new THREE.BoxGeometry(W + 0.2, 0.035, 0.08), gold, 0, y, 0.01);
    const face = add(new THREE.PlaneGeometry(W, H), this.faceMat, 0, FOOT + H / 2, 0.022);
    face.castShadow = false;
    // a pitched roof resting on the posts, its ridge gilded
    const pitch = 0.42, slope = 0.56, ridgeY = postH + 0.05;
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(W + 0.55, 0.035, slope), roof, 0, ridgeY - (Math.sin(pitch) * slope) / 2, (s * Math.cos(pitch) * slope) / 2, s * pitch);
    }
    const ridge = add(new THREE.CylinderGeometry(0.025, 0.025, W + 0.6, 8), gold, 0, ridgeY + 0.01, 0);
    ridge.rotation.z = Math.PI / 2;
    // the live lamp, at the ridge's middle
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0x0f3322, emissive: 0x4cf0a0, emissiveIntensity: 0, roughness: 0.4 });
    this.lamp = add(new THREE.SphereGeometry(0.055, 16, 10), this.lampMat, 0, ridgeY + 0.07, 0);
    this.lamp.visible = false;
    g.traverse((o) => { o.userData.board = true; });

    const ahead = new THREE.Vector3(Math.sin(spot.yaw), 0, Math.cos(spot.yaw));
    this.stand = new THREE.Vector3(spot.at.x, 0, spot.at.z).addScaledVector(ahead, READ_AT);
    this.stand.y = groundHeight(this.stand.x, this.stand.z);
    this.readYaw = spot.yaw + Math.PI;
    // the footprint, turned with it, as the box that holds it
    const across = new THREE.Vector3(Math.cos(spot.yaw), 0, -Math.sin(spot.yaw));
    const hw = W / 2 + 0.2, hd = 0.2;
    const xs = [-1, 1].flatMap((a) => [-1, 1].map((b) => spot.at.x + across.x * a * hw + ahead.x * b * hd));
    const zs = [-1, 1].flatMap((a) => [-1, 1].map((b) => spot.at.z + across.z * a * hw + ahead.z * b * hd));
    this.collider = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    this.draw({ heading: '', empty: '', footer: '', lines: [] });
  }

  /** write the board afresh */
  draw(text: BoardText) {
    const c = this.canvas.getContext('2d')!;
    // paper, a little warm, with a fine border
    c.fillStyle = '#f3e8d2';
    c.fillRect(0, 0, CW, CH);
    c.strokeStyle = '#b08a52';
    c.lineWidth = 6;
    c.strokeRect(14, 14, CW - 28, CH - 28);
    // the heading on a maroon band
    const band = 112;
    c.fillStyle = '#7a1f1f';
    c.fillRect(14, 14, CW - 28, band);
    c.fillStyle = '#f2c768';
    c.font = `700 64px ${SANS}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text.heading, CW / 2, 14 + band / 2 + 2, CW - 120);
    this.live = text.lines.some((l) => l.live);

    let y = 14 + band + 34;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    if (!text.lines.length) {
      c.fillStyle = '#6b5a45';
      c.font = `500 50px ${SANS}`;
      c.textAlign = 'center';
      const rows = wrap(c, text.empty, CW - 160, 4);
      rows.forEach((l, i) => c.fillText(l, CW / 2, CH / 2 + 50 + (i - (rows.length - 1) / 2) * 64));
    }
    // two at most, written large enough to read from the path
    for (const line of text.lines.slice(0, BOARD_LINES)) {
      const x = 66;
      // held here: a gold bar beside it; elsewhere, a quiet one
      c.fillStyle = line.here ? '#c99a3c' : '#cdbfa6';
      c.fillRect(36, y - 6, 10, 200);
      c.font = `800 38px ${SANS}`;
      if (line.live) {
        c.fillStyle = '#1d8552';
        c.beginPath();
        c.arc(x + 14, y + 26, 14, 0, Math.PI * 2);
        c.fill();
        c.fillText(line.when.toUpperCase(), x + 40, y + 40, CW - x - 100);
      } else {
        c.fillStyle = '#8a4f1f';
        c.fillText(line.when, x, y + 40, CW - x - 60);
      }
      c.fillStyle = '#21170f';
      c.font = `700 56px ${SANS}`;
      wrap(c, line.title, CW - x - 50, 2).forEach((l, i) => c.fillText(l, x, y + 108 + i * 64));
      y += 236;
    }
    if (text.footer) {
      c.fillStyle = '#7a1f1f';
      c.font = `700 40px ${SANS}`;
      c.textAlign = 'center';
      c.fillText(text.footer, CW / 2, CH - 42, CW - 80);
    }
    this.texture.needsUpdate = true;
    this.lamp.visible = this.live;
  }

  /** the lamp breathes while something is live; the paper is lit a little more at night */
  update(elapsed: number, night: number) {
    this.faceMat.emissiveIntensity = 0.04 + night * 0.2;
    if (this.live) this.lampMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 3) * 1.4;
  }
}

/** `text` in lines no wider than `max`, at most `rows` of them (the last one cut short with …) */
export function wrap(c: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number, rows: number): string[] {
  const fits = (s: string) => c.measureText(s).width <= max;
  // words, or for Tibetan, syllables (each with its tsheg); anything too long breaks anywhere
  const words = text.trim().split(/(?<=[\s་།])/u).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (let w of words) {
    while (!fits(w.trimEnd())) {
      let n = w.length - 1;
      while (n > 1 && !fits(w.slice(0, n))) n--;
      if (line) { out.push(line.trimEnd()); line = ''; }
      out.push(w.slice(0, n));
      w = w.slice(n);
    }
    if (line && !fits((line + w).trimEnd())) {
      out.push(line.trimEnd());
      line = '';
    }
    line += w;
  }
  if (line.trim()) out.push(line.trimEnd());
  if (out.length <= rows) return out;
  const kept = out.slice(0, rows);
  let last = kept[rows - 1];
  while (last && !fits(`${last}…`)) last = last.slice(0, -1);
  kept[rows - 1] = `${last.trimEnd()}…`;
  return kept;
}

/**
 * Where the notice board stands when the site doesn't say: beside the way in, a few steps
 * ahead and to the right of where visitors arrive, turned toward them. Everyone shares it, so
 * it goes where a phone arrives (inside the site's smaller area), and desktop visitors pass it
 * on their way in.
 */
export function boardSpot(site: Pick<Site, 'spawn' | 'spawnYaw' | 'area'>): { at: THREE.Vector3; yaw: number } {
  const a = site.area;
  const inside = (p: THREE.Vector3, margin: number) => {
    if (!a) return p;
    p.x = Math.min(a.x1 - margin, Math.max(a.x0 + margin, p.x));
    p.z = Math.min(a.z1 - margin, Math.max(a.z0 + margin, p.z));
    return p;
  };
  const arrive = inside(site.spawn.clone(), 1);
  const ahead = new THREE.Vector3(Math.sin(site.spawnYaw), 0, Math.cos(site.spawnYaw));
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const at = inside(arrive.clone().addScaledVector(ahead, 4).addScaledVector(right, 3), 2.5);
  at.y = 0;
  return { at, yaw: Math.atan2(arrive.x - at.x, arrive.z - at.z) };
}
