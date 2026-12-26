import * as THREE from 'three';
import { std } from '../../../kit/materials';
import type { Box2 } from '../../types';
import { BASE, PAV, S, STEPS, T2, T3, Y2, Y3, YP, YR, YS } from './layout';

// The 壇城 as it stands in the hall (photos of 25 Dec 2026): square, white lacquer and gold, the
// same on all four sides but the front. A base with three gold bird medallions a side between
// fluted pilasters, bands of gold rosettes, two tiers above with rows of glass and yellow offering
// bowls, white victory banners on poles and flowers on the ledges, white steps, and on top a
// pavilion of gold columns hung with crystal curtains, greenery and a small gold stupa on its roof.
// The front carries a torma (a plain stand-in until it is photographed).

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement, colour = true) {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** vertical flutes, for the plinth, the pilasters and the gold columns (as a bump map) */
function flutes(n: number) {
  const [c, g] = canvas(256, 16);
  const w = 256 / n;
  for (let i = 0; i < n; i++) {
    const grad = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    grad.addColorStop(0, '#404040');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, '#404040');
    g.fillStyle = grad;
    g.fillRect(i * w, 0, w, 16);
  }
  const t = texture(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** a peacock in relief within a scalloped rim, as on each medallion; drawn twice, for colour and for bump */
function drawMedallion(g: Ctx, s: number, ground: string, raised: string, groove: string) {
  const c = s / 2;
  g.fillStyle = ground;
  g.fillRect(0, 0, s, s);
  g.lineCap = g.lineJoin = 'round';
  // the rim: a raised ring and a groove inside it
  g.strokeStyle = raised;
  g.lineWidth = s * 0.035;
  g.beginPath();
  g.arc(c, c, s * 0.455, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = groove;
  g.lineWidth = s * 0.012;
  g.beginPath();
  g.arc(c, c, s * 0.42, 0, Math.PI * 2);
  g.stroke();
  // the tail: a fan of round feathers sweeping down to the left
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (0.62 + (i % 7) * 0.07);
    const r = s * (0.13 + Math.floor(i / 7) * 0.075);
    const x = c - s * 0.02 + Math.cos(a) * r, y = c + s * 0.08 + Math.sin(a) * r;
    g.fillStyle = raised;
    g.beginPath();
    g.arc(x, y, s * 0.032, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = groove;
    g.beginPath();
    g.arc(x, y, s * 0.013, 0, Math.PI * 2);
    g.fill();
  }
  // the body and the folded wing in scales
  g.fillStyle = raised;
  g.beginPath();
  g.ellipse(c + s * 0.04, c + s * 0.05, s * 0.13, s * 0.085, -0.5, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = groove;
  g.lineWidth = s * 0.006;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc(c + s * (0.0 + (i % 3) * 0.04), c + s * (0.02 + Math.floor(i / 3) * 0.035), s * 0.025, 0, Math.PI);
    g.stroke();
  }
  // the neck rising to a crested head, the legs below
  g.strokeStyle = raised;
  g.lineWidth = s * 0.04;
  g.beginPath();
  g.moveTo(c + s * 0.12, c - s * 0.01);
  g.quadraticCurveTo(c + s * 0.2, c - s * 0.12, c + s * 0.13, c - s * 0.22);
  g.stroke();
  g.fillStyle = raised;
  g.beginPath();
  g.arc(c + s * 0.13, c - s * 0.235, s * 0.03, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = s * 0.008;
  for (const dx of [-0.02, 0, 0.02]) {
    g.beginPath();
    g.moveTo(c + s * 0.13, c - s * 0.26);
    g.lineTo(c + s * (0.13 + dx), c - s * 0.31);
    g.stroke();
  }
  g.lineWidth = s * 0.014;
  for (const dx of [0.02, 0.08]) {
    g.beginPath();
    g.moveTo(c + s * dx, c + s * 0.12);
    g.lineTo(c + s * (dx + 0.01), c + s * 0.22);
    g.stroke();
  }
}

/** a gold rosette: a boss, a ring and twelve petals */
function drawRosette(g: Ctx, s: number, ground: string, raised: string, groove: string) {
  const c = s / 2;
  g.fillStyle = ground;
  g.fillRect(0, 0, s, s);
  g.fillStyle = raised;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.ellipse(c + Math.cos(a) * s * 0.3, c + Math.sin(a) * s * 0.3, s * 0.13, s * 0.06, a, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = groove;
  g.lineWidth = s * 0.03;
  g.beginPath();
  g.arc(c, c, s * 0.17, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = raised;
  g.beginPath();
  g.arc(c, c, s * 0.11, 0, Math.PI * 2);
  g.fill();
}

function relief(draw: (g: Ctx, s: number, ground: string, raised: string, groove: string) => void, size: number) {
  const [c, g] = canvas(size, size);
  draw(g, size, '#c39433', '#f2d68a', '#7a561c');
  const [b, h] = canvas(size, size);
  draw(h, size, '#7a7a7a', '#ffffff', '#202020');
  return { map: texture(c), bump: texture(b, false) };
}

/** an eight-lobed medallion, uv spanning its square */
function scallopGeometry(r: number) {
  const shape = new THREE.Shape();
  const n = 160;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.94 + 0.06 * Math.abs(Math.cos(a * 4)));
    if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const geo = new THREE.ShapeGeometry(shape, 1);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * r) + 0.5, pos.getY(i) / (2 * r) + 0.5);
  return geo;
}

/** the four faces: outward normal (x, z), the tangent along it, and the yaw that turns +z to the normal; the front (0) faces −z */
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([nx, nz]) => ({ nx, nz, tx: -nz, tz: nx, yaw: Math.atan2(nx, nz) }));
type Side = (typeof SIDES)[number];
const onSide = (s: Side, d: number, u: number, y: number) => new THREE.Vector3(s.nx * d + s.tx * u, y, s.nz * d + s.tz * u);

export interface Mandala {
  group: THREE.Group;
  collider: Box2;
  /** the ledges flowers come to rest on */
  ledges: { x0: number; x1: number; z0: number; z1: number; y: number }[];
  /** where the incense holder on the front ledge stands (the top of its sand) */
  holder: THREE.Vector3;
  update(night: number, elapsed: number): void;
}

export function buildMandala(rng: () => number): Mandala {
  const group = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T) => { group.add(o); return o; };
  const solid = (geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, yaw = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(p);
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    return add(m);
  };

  const white = std(0xf3efe6, { roughness: 0.32, envMapIntensity: 0.7 });
  const fluteTex = flutes(8);
  const fluted = (repeat: number) => {
    const t = fluteTex.clone();
    t.repeat.set(repeat, 1);
    t.needsUpdate = true;
    return std(0xf3efe6, { roughness: 0.34, bumpMap: t, bumpScale: 1.2 });
  };
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8aa48, metalness: 0.85, roughness: 0.3 });
  const goldColumn = (() => {
    const t = fluteTex.clone();
    t.repeat.set(4, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: 0xd8aa48, metalness: 0.85, roughness: 0.32, bumpMap: t, bumpScale: 1.5 });
  })();
  const med = relief(drawMedallion, 512);
  const medallionMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: med.map, bumpMap: med.bump, bumpScale: 2.2, metalness: 0.8, roughness: 0.34 });
  const ros = relief(drawRosette, 128);
  const rosetteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: ros.map, bumpMap: ros.bump, bumpScale: 1.6, metalness: 0.8, roughness: 0.34 });

  // ---- the base ----------------------------------------------------------------------
  const B = BASE, bottomBand = 0.11 * S;
  solid(new THREE.BoxGeometry(2 * B.half + 0.05, B.plinth, 2 * B.half + 0.05), fluted(48), new THREE.Vector3(0, B.plinth / 2, 0));
  solid(new THREE.BoxGeometry(2 * B.half, B.h - B.plinth, 2 * B.half), white, new THREE.Vector3(0, B.plinth + (B.h - B.plinth) / 2, 0));
  solid(new THREE.BoxGeometry(2 * B.half + 0.03, B.band, 2 * B.half + 0.03), white, new THREE.Vector3(0, B.h - B.band / 2, 0));
  solid(new THREE.BoxGeometry(2 * B.half + 0.02, bottomBand, 2 * B.half + 0.02), white, new THREE.Vector3(0, B.plinth + bottomBand / 2, 0));

  const panelY0 = B.plinth + bottomBand + 0.015, panelY1 = B.h - B.band - 0.015;
  const panelH = panelY1 - panelY0, panelW = 0.95 * S, panelYc = (panelY0 + panelY1) / 2;
  const medallionGeo = scallopGeometry(Math.min(panelW, panelH) * 0.44);
  const frameT = 0.022 * S;
  const pilasterMat = fluted(3);
  const rosettes: THREE.Matrix4[] = [];
  const rosette = (p: THREE.Vector3, yaw: number, r: number) => {
    rosettes.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(r, r, 1)));
  };
  const PILASTERS = [-1.725, -0.575, 0.575, 1.725].map((u) => u * S);
  for (const s of SIDES) {
    const d = B.half;
    for (const u of [-1.15 * S, 0, 1.15 * S]) {
      // gold frame round the panel, the medallion within
      for (const [w, h, du, dy] of [
        [panelW, frameT, 0, panelH / 2], [panelW, frameT, 0, -panelH / 2],
        [frameT, panelH, panelW / 2, 0], [frameT, panelH, -panelW / 2, 0],
      ] as const) {
        solid(new THREE.BoxGeometry(w, h, 0.012), gold, onSide(s, d + 0.006, u + du, panelYc + dy), s.yaw);
      }
      const m = solid(medallionGeo, medallionMat, onSide(s, d + 0.008, u, panelYc), s.yaw);
      // the birds face the middle of each side, as in the photos
      if (u < 0) m.scale.x = -1;
      m.castShadow = false;
    }
    for (const u of PILASTERS) {
      solid(new THREE.BoxGeometry(0.1 * S, panelH, 0.03), pilasterMat, onSide(s, d + 0.015, u, panelYc), s.yaw);
    }
    // rosettes along the bands, a larger one over each pilaster
    for (let u = -1.65 * S; u <= 1.651 * S; u += 0.2 * S) {
      if (PILASTERS.some((p) => Math.abs(p - u) < 0.09 * S)) continue;
      rosette(onSide(s, d + 0.017, u, B.h - B.band / 2), s.yaw, 0.045 * S);
      rosette(onSide(s, d + 0.012, u, B.plinth + bottomBand / 2), s.yaw, 0.035 * S);
    }
    for (const u of PILASTERS) {
      rosette(onSide(s, d + 0.017, u, B.h - B.band / 2), s.yaw, 0.072 * S);
      rosette(onSide(s, d + 0.012, u, B.plinth + bottomBand / 2), s.yaw, 0.05 * S);
    }
  }

  // ---- the two tiers and the steps -----------------------------------------------------
  for (const [T, y0, step] of [[T2, Y2, 0.45 * S], [T3, Y3, 0.4 * S]] as const) {
    solid(new THREE.BoxGeometry(2 * T.half, T.h, 2 * T.half), white, new THREE.Vector3(0, y0 + T.h / 2, 0));
    for (const s of SIDES) {
      for (let u = -T.half + step / 2; u < T.half - 0.01; u += step / 2) {
        const big = Math.round((u + T.half - step / 2) / (step / 2)) % 2 === 0;
        rosette(onSide(s, T.half + 0.003, u, y0 + T.h / 2), s.yaw, (big ? 0.085 : 0.04) * S);
      }
    }
  }
  STEPS.halves.forEach((half, i) => {
    solid(new THREE.BoxGeometry(2 * half, STEPS.h, 2 * half), white, new THREE.Vector3(0, YS + STEPS.h * (i + 0.5), 0));
  });

  const rosetteMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), rosetteMat, rosettes.length);
  rosettes.forEach((m, i) => rosetteMesh.setMatrixAt(i, m));
  add(rosetteMesh);

  // ---- the pavilion ----------------------------------------------------------------------
  const c = PAV.half - 0.06 * S;
  const capH = 0.2 * S, colH = PAV.h - capH;
  for (const [x, z] of [[c, c], [-c, c], [c, -c], [-c, -c]]) {
    solid(new THREE.CylinderGeometry(0.11 * S, 0.12 * S, 0.06 * S, 20), white, new THREE.Vector3(x, YP + 0.03 * S, z));
    solid(new THREE.CylinderGeometry(0.075 * S, 0.08 * S, colH, 18), goldColumn, new THREE.Vector3(x, YP + colH / 2, z));
    solid(new THREE.CylinderGeometry(0.135 * S, 0.125 * S, capH, 24), white, new THREE.Vector3(x, YP + colH + capH / 2, z));
  }
  const roofH = 0.09 * S;
  solid(new THREE.BoxGeometry(2 * PAV.half + 0.18 * S, roofH, 2 * PAV.half + 0.18 * S), white, new THREE.Vector3(0, YR + roofH / 2, 0));
  // inside the curtains, pale and softly lit, as the photos show it
  const core = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.6, emissive: 0xfff0d2, emissiveIntensity: 0.15 });
  solid(new THREE.BoxGeometry(2 * (c - 0.12 * S), PAV.h - 0.06, 2 * (c - 0.12 * S)), core, new THREE.Vector3(0, YP + (PAV.h - 0.06) / 2, 0));

  // crystal curtains: strands of faceted beads between the columns on every side
  const beads: THREE.Matrix4[] = [];
  const beadY0 = YP + 0.05, beadY1 = YR - 0.04;
  for (const s of SIDES) {
    for (let u = -c + 0.07 * S; u <= c - 0.07 * S + 1e-6; u += 0.035) {
      for (let y = beadY0; y <= beadY1; y += 0.028) {
        const p = onSide(s, c - 0.02, u, y);
        beads.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI), new THREE.Vector3(1, 1.3, 1)));
      }
    }
  }
  const crystal = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.06, envMapIntensity: 1.6 });
  const beadMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.011, 0), crystal, beads.length);
  beads.forEach((m, i) => beadMesh.setMatrixAt(i, m));
  add(beadMesh);

  // greenery and dark red amaranth hanging from the roof's corners
  const leafGreen = std(0x55803a, { roughness: 0.8 }), amaranth = std(0x6e1a33, { roughness: 0.8 });
  for (const [x, z] of [[c, -c], [-c, -c], [c, c], [-c, c]]) {
    for (let i = 0; i < 6; i++) {
      const len = 0.3 + rng() * 0.45;
      const front = z < 0;
      const mat = front && i % 3 === 1 ? amaranth : leafGreen;
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.006, len, 5), mat);
      strand.position.set(x + (rng() - 0.5) * 0.12, YR - len / 2, z + (z < 0 ? -0.04 : 0.04) + (rng() - 0.5) * 0.06);
      strand.rotation.z = (rng() - 0.5) * 0.15;
      add(strand);
    }
  }

  // the small gold stupa on the roof (a Namgyal stupa: three round steps under the dome), red roses beside it
  const stupa = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, y: number) => {
    const m = new THREE.Mesh(geo, gold);
    m.position.y = y;
    m.castShadow = true;
    stupa.add(m);
  };
  let y = 0;
  const layer = (geo: THREE.BufferGeometry, h: number) => { part(geo, y + h / 2); y += h; };
  layer(new THREE.BoxGeometry(0.3 * S, 0.05 * S, 0.3 * S), 0.05 * S);
  for (const r of [0.14, 0.12, 0.1]) layer(new THREE.CylinderGeometry(r * S, r * S, 0.035 * S, 24), 0.035 * S);
  part(new THREE.SphereGeometry(0.095 * S, 24, 16), y + 0.08 * S);
  y += 0.17 * S;
  layer(new THREE.BoxGeometry(0.08 * S, 0.05 * S, 0.08 * S), 0.05 * S);
  part(new THREE.ConeGeometry(0.045 * S, 0.2 * S, 16), y + 0.1 * S);
  for (let i = 0; i < 6; i++) part(new THREE.TorusGeometry((0.042 - i * 0.006) * S, 0.006 * S, 6, 16).rotateX(Math.PI / 2), y + (0.02 + i * 0.028) * S);
  y += 0.2 * S;
  layer(new THREE.CylinderGeometry(0.055 * S, 0.055 * S, 0.012 * S, 20), 0.012 * S);
  part(new THREE.TorusGeometry(0.03 * S, 0.008 * S, 6, 16, Math.PI).rotateZ(Math.PI), y + 0.03 * S);
  part(new THREE.SphereGeometry(0.018 * S, 12, 8), y + 0.04 * S);
  part(new THREE.OctahedronGeometry(0.016 * S), y + 0.075 * S);
  stupa.position.set(0, YR + roofH, 0);
  add(stupa);
  const rose = std(0xa8182e, { roughness: 0.7 });
  for (const x of [-0.34, 0.34]) {
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 0), rose);
      r.position.set(x * S + (rng() - 0.5) * 0.08, YR + roofH + 0.03 + rng() * 0.05, (rng() - 0.5) * 0.1);
      add(r);
    }
  }

  // ---- offerings on the ledges -------------------------------------------------------------
  const bowlGeo = new THREE.CylinderGeometry(0.045, 0.034, 0.04, 14);
  const glass = new THREE.MeshStandardMaterial({ color: 0xe6f0f3, roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.55, envMapIntensity: 1.4 });
  const saffron = new THREE.MeshStandardMaterial({ color: 0xf0c238, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.88 });
  const glassBowls: THREE.Vector3[] = [], yellowBowls: THREE.Vector3[] = [];
  const row = (list: THREE.Vector3[], d: number, yTop: number, skipFront = 0) => {
    for (const s of SIDES) {
      for (let u = -(d - 0.08); u <= d - 0.08 + 1e-6; u += 0.105) {
        if (s === SIDES[0] && Math.abs(u) < skipFront) continue;
        list.push(onSide(s, d, u, yTop + 0.02));
      }
    }
  };
  // the front's middle is kept for the torma and the incense
  row(glassBowls, B.half - 0.055, Y2, 0.55);
  row(glassBowls, B.half - 0.16, Y2, 0.55);
  row(glassBowls, T2.half - 0.05, Y3);
  row(yellowBowls, T2.half - 0.15, Y3);
  for (const [list, mat] of [[glassBowls, glass], [yellowBowls, saffron]] as const) {
    const mesh = new THREE.InstancedMesh(bowlGeo, mat, list.length);
    list.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    add(mesh);
  }

  // white victory banners on poles: at the corners and along each ledge
  const pole = std(0xd6d3cc, { metalness: 0.6, roughness: 0.35 });
  const knob = std(0x9a6a3c, { roughness: 0.6 });
  const cloth = std(0xf8f6f0, { roughness: 0.9, side: THREE.DoubleSide });
  const banner = (x: number, z: number, y0: number) => {
    const h = 0.62 * S;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, h, 6), pole);
    p.position.set(x, y0 + h / 2, z);
    add(p);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), knob);
    k.position.set(x, y0 + h + 0.012, z);
    add(k);
    const geo = new THREE.ConeGeometry(0.075, 0.34, 7, 3, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const f = 0.5 - pos.getY(i) / 0.34; // 0 at the top, 1 at the hem
      pos.setX(i, pos.getX(i) * (1 + (rng() - 0.5) * 0.35 * f));
      pos.setZ(i, pos.getZ(i) * (1 + (rng() - 0.5) * 0.35 * f));
    }
    geo.computeVertexNormals();
    const cl = new THREE.Mesh(geo, cloth);
    cl.position.set(x, y0 + h - 0.17, z);
    cl.rotation.y = rng() * Math.PI;
    cl.castShadow = true;
    add(cl);
  };
  const bd = B.half - 0.1, t2 = T2.half - 0.1, t3 = T3.half - 0.04;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    banner(sx * bd, sz * bd, Y2);
    banner(sx * t2, sz * t2, Y3);
    banner(sx * t3, sz * t3, YS);
  }
  for (const s of SIDES) {
    for (const u of [-0.62, 0.62]) {
      const p = onSide(s, bd, u, 0);
      banner(p.x, p.z, Y2);
    }
    const q = onSide(s, t2, 0, 0);
    banner(q.x, q.z, Y3);
  }

  // flowers: round arrangements on the base ledge, toward each corner
  const sets = [[0x9cc76a, 0xdce8a4, 0x6f9a48], [0xf2c230, 0xf6dc6a, 0xe0a020], [0xd9779a, 0xf0b6c8, 0x9a5aa8], [0xb8203a, 0xf3efe8, 0xd23a52]];
  const petal = new THREE.IcosahedronGeometry(1, 0);
  const bouquet = (at: THREE.Vector3, colours: number[]) => {
    const n = 22;
    const mats = colours.map((col) => std(col, { roughness: 0.75 }));
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.1;
      const m = new THREE.Mesh(petal, mats[i % mats.length]);
      const size = 0.026 + rng() * 0.02;
      m.scale.setScalar(size);
      m.position.set(at.x + Math.cos(a) * r, at.y + 0.04 + (0.1 - r) * 0.7 + rng() * 0.02, at.z + Math.sin(a) * r);
      add(m);
    }
  };
  SIDES.forEach((s, k) => {
    for (const u of [-0.95, 0.95]) bouquet(onSide(s, B.half - 0.13, u, Y2), sets[(k + (u > 0 ? 1 : 0)) % sets.length]);
  });

  // the front's torma: a plain white torma with red butter discs, a stand-in until it is photographed
  const tormaGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.085, 0), new THREE.Vector2(0.09, 0.03), new THREE.Vector2(0.07, 0.1),
    new THREE.Vector2(0.05, 0.2), new THREE.Vector2(0.028, 0.3), new THREE.Vector2(0.012, 0.36), new THREE.Vector2(0, 0.38),
  ], 18);
  const tormaWhite = std(0xf6efe0, { roughness: 0.7 });
  const tormaAt = onSide(SIDES[0], B.half - 0.12, 0, Y2);
  solid(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24), gold, tormaAt.clone().setY(Y2 + 0.01));
  solid(tormaGeo, tormaWhite, tormaAt.clone().setY(Y2 + 0.02));
  const butter = std(0xc0283a, { roughness: 0.6 });
  for (const [h, r] of [[0.08, 0.02], [0.17, 0.016], [0.25, 0.012]]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.006, 14).rotateX(Math.PI / 2), butter);
    const radius = 0.085 - h * 0.2;
    disc.position.set(tormaAt.x, Y2 + 0.02 + h, tormaAt.z - radius);
    add(disc);
  }

  // petals tossed in offering lie on the floor round about, most of them before the front
  const petalMats = [0xb8203a, 0xe58aa6, 0xf3efe8, 0xd23a52].map((col) => std(col, { roughness: 0.8, side: THREE.DoubleSide }));
  const petalGeo = new THREE.CircleGeometry(0.022, 6).rotateX(-Math.PI / 2);
  petalMats.forEach((mat, k) => {
    const n = 70;
    const mesh = new THREE.InstancedMesh(petalGeo, mat, n);
    for (let i = 0; i < n; i++) {
      const front = rng() < 0.6;
      const x = (rng() - 0.5) * (front ? 3 : 5.4);
      const z = front ? -B.half - 0.15 - rng() * 1.6 : (rng() - 0.5) * 5.4;
      // not under the base
      const zz = Math.abs(x) < B.half + 0.1 && Math.abs(z) < B.half + 0.1 ? Math.sign(z || 1) * (B.half + 0.2 + rng() * 0.6) : z;
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0.004 + k * 0.0005, zz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI),
        new THREE.Vector3(1, 1, 0.7 + rng() * 0.6),
      ));
    }
    mesh.receiveShadow = true;
    add(mesh);
  });

  // stage light on the front by night, as in the hall, and the curtains' glow
  const spot = new THREE.SpotLight(0xffe4b8, 0, 22, 0.55, 0.6, 1.2);
  spot.position.set(0, 9, -6.5);
  spot.target.position.set(0, 1.3, 0);
  add(spot);
  add(spot.target);
  const glow = new THREE.PointLight(0xfff0d0, 0, 5, 1.8);
  glow.position.set(0, YP + PAV.h * 0.5, 0);
  add(glow);

  const h = B.half + 0.06;
  return {
    group,
    collider: { x0: -h, x1: h, z0: -h, z1: h },
    ledges: [
      { x0: -B.half, x1: B.half, z0: -B.half, z1: B.half, y: Y2 },
      { x0: -T2.half, x1: T2.half, z0: -T2.half, z1: T2.half, y: Y3 },
      { x0: -T3.half, x1: T3.half, z0: -T3.half, z1: T3.half, y: YS },
    ],
    holder: onSide(SIDES[0], B.half - 0.12, 0.38, Y2 + 0.06),
    update(night: number) {
      spot.intensity = night * 60;
      glow.intensity = 0.4 + night * 3;
      core.emissiveIntensity = 0.15 + night * 0.6;
    },
  };
}
