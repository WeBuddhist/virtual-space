import * as THREE from 'three';
import { canopy, limb, trunk, type Cluster } from '../../../kit/foliage';
import { std } from '../../../kit/materials';
import type { Box2 } from '../../types';
import { BOUNDS, BURNER_AT, POOLS, TREES } from './layout';

// The land the sadhana sees before the practitioner (6-2-3): "earth formed of many kinds of
// precious jewels, smooth like the palm of a hand, with abundant wish-fulfilling trees, pools
// of amṛta, and inconceivable clouds of delightful offerings"; among the offerings, parasols
// and victory banners (6-5-38, 6-5-42).

const near = (x: number, z: number, area?: Box2, margin = 8) =>
  !area || (x > area.x0 - margin && x < area.x1 + margin && z > area.z0 - margin && z < area.z1 + margin);

/** the jewelled ground: pale jade set in gold, flecked with lapis, turquoise, ruby and emerald */
function jewelGround() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7fae8e';
  g.fillRect(0, 0, s, s);
  // square settings, like inlay
  g.strokeStyle = 'rgba(214, 178, 96, 0.55)';
  g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * s / 4, 0); g.lineTo(i * s / 4, s); g.stroke();
    g.beginPath(); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke();
  }
  const gems = ['#3a5fbf', '#3fb5a8', '#c23a4a', '#2f9a5a', '#e0b23c', '#ffffff'];
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = gems[i % gems.length];
    g.globalAlpha = 0.18 + Math.random() * 0.3;
    g.beginPath();
    g.arc(Math.random() * s, Math.random() * s, 0.8 + Math.random() * 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** a soft offering cloud, white with a rainbow rim */
function cloudTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const puffs: [number, number, number][] = [[0.5, 0.56, 0.26], [0.32, 0.6, 0.18], [0.68, 0.6, 0.19], [0.42, 0.44, 0.17], [0.6, 0.44, 0.16]];
  const rim = ['rgba(120,170,255,0.35)', 'rgba(140,220,170,0.3)', 'rgba(255,220,120,0.3)', 'rgba(255,150,150,0.28)'];
  rim.forEach((col, k) => {
    for (const [x, y, r] of puffs) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x * s, y * s, (r + 0.035 * (rim.length - k)) * s, 0, Math.PI * 2);
      g.fill();
    }
  });
  for (const [x, y, r] of puffs) {
    const grad = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.8, 'rgba(250,250,255,0.95)');
    grad.addColorStop(1, 'rgba(245,245,255,0.6)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x * s, y * s, r * s, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** a white silk parasol with a gold finial, a striped valance and hanging streamers */
function parasol(silk: THREE.Material, gold: THREE.Material, valance: THREE.Material[]) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.38), silk);
  dome.scale.set(1.2, 0.55, 1.2);
  g.add(dome);
  valance.forEach((m, i) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.95 - i * 0.02, 0.97 - i * 0.02, 0.12, 24, 1, true), m);
    band.position.y = 0.38 - i * 0.12;
    g.add(band);
  });
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 10), gold);
  fin.position.y = 0.72;
  g.add(fin);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), gold);
  ball.position.y = 0.55;
  g.add(ball);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.9), valance[i % valance.length]);
    s.position.set(Math.cos(a) * 0.92, -0.2, Math.sin(a) * 0.92);
    s.rotation.y = -a + Math.PI / 2;
    g.add(s);
  }
  return g;
}

/** a cylindrical victory banner of layered silks with a gold finial */
function victoryBanner(silks: THREE.Material[], gold: THREE.Material) {
  const g = new THREE.Group();
  silks.forEach((m, i) => {
    const r = 0.42 - i * 0.015;
    const layer = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.04, 0.32, 20, 1, true), m);
    layer.position.y = -i * 0.3;
    g.add(layer);
  });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 20), gold);
  top.position.y = 0.17;
  g.add(top);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 10), gold);
  fin.position.y = 0.42;
  g.add(fin);
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), gold);
  jewel.position.y = 0.7;
  g.add(jewel);
  return g;
}

export function buildLand(rng: () => number, area?: Box2) {
  const group = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T) => { group.add(o); return o; };
  const floor: THREE.Object3D[] = [];
  const colliders: Box2[] = [];

  // ---- the ground ----------------------------------------------------------------------
  const groundTex = jewelGround();
  groundTex.repeat.set(56, 56);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), std(0xffffff, { map: groundTex, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.35 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  floor.push(add(ground));

  // ---- pools of amṛta, with white jewel rims and lotuses -----------------------------------
  const rimMat = std(0xf4f0e6, { roughness: 0.3 });
  const amrita = new THREE.MeshStandardMaterial({ color: 0x7fc4b8, roughness: 0.06, metalness: 0.1, emissive: 0x8fd6c8, emissiveIntensity: 0.05 });
  const pad = std(0x4f8a3e, { roughness: 0.7, side: THREE.DoubleSide });
  const lotusPink = std(0xf1a9c0, { roughness: 0.6 }), lotusWhite = std(0xfbf5ee, { roughness: 0.6 });
  for (const P of POOLS) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.d), amrita);
    water.rotation.x = -Math.PI / 2;
    water.position.set(P.x, 0.12, P.z);
    add(water);
    for (const [w, d, dx, dz] of [
      [P.w + 0.5, 0.25, 0, -P.d / 2 - 0.125], [P.w + 0.5, 0.25, 0, P.d / 2 + 0.125],
      [0.25, P.d, -P.w / 2 - 0.125, 0], [0.25, P.d, P.w / 2 + 0.125, 0],
    ]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), rimMat);
      rim.position.set(P.x + dx, 0.14, P.z + dz);
      rim.castShadow = rim.receiveShadow = true;
      add(rim);
    }
    colliders.push({ x0: P.x - P.w / 2 - 0.3, x1: P.x + P.w / 2 + 0.3, z0: P.z - P.d / 2 - 0.3, z1: P.z + P.d / 2 + 0.3 });
    for (let i = 0; i < 9; i++) {
      const x = P.x + (rng() - 0.5) * (P.w - 0.8), z = P.z + (rng() - 0.5) * (P.d - 0.8);
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.28 + rng() * 0.12, 14, 0.3, Math.PI * 2 - 0.3), pad);
      leaf.rotation.x = -Math.PI / 2;
      leaf.rotation.z = rng() * Math.PI * 2;
      leaf.position.set(x, 0.13, z);
      add(leaf);
      if (i % 2 === 0) {
        const flower = new THREE.Group();
        const mat = i % 4 === 0 ? lotusWhite : lotusPink;
        for (let k = 0; k < 8; k++) {
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat);
          petal.scale.set(0.45, 1, 0.3);
          const a = (k / 8) * Math.PI * 2;
          petal.position.set(Math.cos(a) * 0.06, 0.07, Math.sin(a) * 0.06);
          petal.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
          flower.add(petal);
        }
        flower.position.set(x + 0.1, 0.13, z + 0.05);
        add(flower);
      }
    }
  }

  // ---- wish-fulfilling trees hung with jewels ---------------------------------------------
  const bark = std(0x6d5644, { roughness: 0.95 });
  const clusters: Cluster[] = [];
  const jewelAt: THREE.Vector3[] = [];
  for (const [x, z] of TREES) {
    const at = new THREE.Vector3(x, 0, z);
    const h = 3.4 + rng() * 1.8;
    const tree = new THREE.Group();
    tree.add(trunk(h, 0.3 + rng() * 0.08, bark, 6, 0.5));
    const top = new THREE.Vector3(0, h, 0);
    const n = 4;
    const tips: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.6;
      const tip = new THREE.Vector3(Math.cos(a) * (1.5 + rng()), h + 1.3 + rng() * 1.4, Math.sin(a) * (1.5 + rng()));
      tree.add(limb(top, tip, 0.18, 0.07, bark));
      tips.push(tip);
    }
    if (!near(x, z, area)) continue;
    for (const tip of tips) {
      const centre = tip.clone().add(at).add(new THREE.Vector3(0, 0.4, 0));
      clusters.push({ center: centre, radius: 2.1 + rng() * 0.5, count: 320 });
      // jewels hang beneath the leaves
      for (let k = 0; k < 7; k++) {
        const a = rng() * Math.PI * 2, r = 0.6 + rng() * 1.5;
        jewelAt.push(new THREE.Vector3(centre.x + Math.cos(a) * r, centre.y - 1.3 - rng() * 0.7, centre.z + Math.sin(a) * r));
      }
    }
    clusters.push({ center: new THREE.Vector3(0, h + 2.3, 0).add(at), radius: 2.5, count: 380 });
    tree.position.copy(at);
    add(tree);
    colliders.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
  }
  const leaves = canopy(clusters, 'mango', rng, { size: 1.5, sun: 0x6fa03c, shade: 0x2c5020 });
  add(leaves.group);
  const jewelColours = [0x2f5fd0, 0xd0283c, 0x22a05a, 0xf0c030, 0xf6f6ff, 0x30b8c0];
  const jewelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.12, emissive: 0xffffff, emissiveIntensity: 0.08 });
  const jewels = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09, 0), jewelMat, jewelAt.length);
  jewelAt.forEach((p, i) => {
    jewels.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1.5, 1)));
    jewels.setColorAt(i, new THREE.Color(jewelColours[i % jewelColours.length]));
  });
  add(jewels);

  // ---- flowers about the trees and pools -----------------------------------------------------
  const blossomColours = [0xf1a9c0, 0xfbf5ee, 0xf2c230, 0x9a5aa8, 0xe8506a];
  const spots: THREE.Vector3[] = [];
  for (const [x, z] of TREES) {
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2, r = 1.4 + rng() * 2.5;
      spots.push(new THREE.Vector3(x + Math.cos(a) * r, 0, z + Math.sin(a) * r));
    }
  }
  for (const P of POOLS) for (const dx of [-1, 1]) spots.push(new THREE.Vector3(P.x + dx * (P.w / 2 + 1.2), 0, P.z + (rng() - 0.5) * 2));
  const blossoms: { p: THREE.Vector3; c: number }[] = [];
  for (const s of spots) {
    if (!near(s.x, s.z, area)) continue;
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.6;
      blossoms.push({ p: new THREE.Vector3(s.x + Math.cos(a) * r, 0.05 + rng() * 0.12, s.z + Math.sin(a) * r), c: blossomColours[Math.floor(rng() * blossomColours.length)] });
    }
  }
  const blossomMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.045, 1), std(0xffffff, { roughness: 0.7 }), blossoms.length);
  const flat = new THREE.Vector3(1, 0.6, 1), none = new THREE.Quaternion();
  blossoms.forEach((b, i) => {
    blossomMesh.setMatrixAt(i, new THREE.Matrix4().compose(b.p, none, flat));
    blossomMesh.setColorAt(i, new THREE.Color(b.c));
  });
  add(blossomMesh);
  // each clump of blossoms rises from low leaves
  const leafy = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), std(0x5b8f3c, { roughness: 0.8 }), spots.length);
  let clumps = 0;
  for (const s of spots) {
    if (!near(s.x, s.z, area)) continue;
    leafy.setMatrixAt(clumps++, new THREE.Matrix4().compose(new THREE.Vector3(s.x, 0.02, s.z), none, new THREE.Vector3(0.75, 0.14, 0.75)));
  }
  leafy.count = clumps;
  add(leafy);

  // ---- the incense burner by the way in -------------------------------------------------------
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 0.8, roughness: 0.4 });
  const burner = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.42, 0.6, 24), bronze);
  bowl.position.y = 0.7;
  const lid = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.7, 8), bronze);
  lid.position.y = 1.35;
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.5, 10), bronze);
  chimney.position.y = 1.85;
  burner.add(bowl, lid, chimney);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.45, 8), bronze);
    leg.position.set(Math.cos(a) * 0.34, 0.22, Math.sin(a) * 0.34);
    burner.add(leg);
  }
  burner.position.set(BURNER_AT.x, 0, BURNER_AT.z);
  burner.traverse((o) => { o.userData.burner = true; });
  add(burner);
  colliders.push({ x0: BURNER_AT.x - 0.7, x1: BURNER_AT.x + 0.7, z0: BURNER_AT.z - 0.7, z1: BURNER_AT.z + 0.7 });

  // ---- offerings in the sky: parasols, victory banners and clouds -----------------------------
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8aa48, metalness: 0.85, roughness: 0.3 });
  const silk = (c: number) => std(c, { roughness: 0.7, side: THREE.DoubleSide });
  const white = silk(0xfbf8f0), yellow = silk(0xf2c230), red = silk(0xc0283a), blue = silk(0x2f5fb0), green = silk(0x2f9a5a);
  const floating: { o: THREE.Object3D; base: THREE.Vector3; phase: number }[] = [];
  const ring = 8;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + 0.2;
    const r = 11 + (i % 2) * 4;
    const o = i % 2 === 0 ? parasol(white, gold, [yellow, red, blue]) : victoryBanner([white, yellow, red, blue, green], gold);
    const base = new THREE.Vector3(Math.cos(a) * r, 8.5 + (i % 3) * 1.6, Math.sin(a) * r);
    o.position.copy(base);
    o.scale.setScalar(i % 2 === 0 ? 1.1 : 1);
    o.userData.noMerge = true;
    add(o);
    floating.push({ o, base, phase: rng() * 10 });
  }
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: true });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.3;
    const r = 45 + rng() * 55;
    const cloud = new THREE.Sprite(cloudMat);
    const s = 18 + rng() * 22;
    cloud.scale.set(s, s * 0.6, 1);
    cloud.position.set(Math.cos(a) * r, 16 + rng() * 22, Math.sin(a) * r);
    add(cloud);
  }

  // a ring of low jewel kerbs marks the edge of where visitors may walk
  const kerb = std(0xf1ebdd, { roughness: 0.35 });
  const W = BOUNDS;
  for (const [x, z, w, d] of [
    [(W.x0 + W.x1) / 2, W.z0 - 0.2, W.x1 - W.x0 + 0.8, 0.4], [(W.x0 + W.x1) / 2, W.z1 + 0.2, W.x1 - W.x0 + 0.8, 0.4],
    [W.x0 - 0.2, (W.z0 + W.z1) / 2, 0.4, W.z1 - W.z0], [W.x1 + 0.2, (W.z0 + W.z1) / 2, 0.4, W.z1 - W.z0],
  ] as const) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), kerb);
    k.position.set(x, 0.125, z);
    k.receiveShadow = true;
    add(k);
  }

  return {
    group, floor, colliders, burner,
    update(night: number, elapsed: number) {
      leaves.uTime.value = elapsed;
      amrita.emissiveIntensity = 0.05 + night * 0.35;
      // clouds dim with the sky
      cloudMat.color.setScalar(1 - night * 0.78);
      jewelMat.emissiveIntensity = 0.08 + night * 0.5;
      for (const f of floating) {
        f.o.position.y = f.base.y + Math.sin(elapsed * 0.4 + f.phase) * 0.35;
        f.o.rotation.y = elapsed * 0.05 + f.phase;
      }
    },
  };
}
