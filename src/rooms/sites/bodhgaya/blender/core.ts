import * as THREE from 'three';
import { lamplit } from './trees';

// The dark stone just behind the carved faces of the towers. The faces are separate reliefs, and
// where two of them meet at a corner a hairline can stay open; the core keeps the sky out of it.

type Ring = [y: number, half: number];
const TOWER: Ring[] = [[6.9, 6.6], [13.5, 6.95], [16, 6.45], [19, 6.1], [22, 5.95], [25, 5.5], [28, 5.05], [31, 4.6], [34, 4.1], [37, 3.7], [40, 3.45], [41, 2], [42, 1.15], [46, 1.1], [49, 0.5], [49.6, 0.2]];
const CORNER: Ring[] = [[6.9, 1.6], [11.2, 1.68], [12, 1.55], [13.4, 1.4], [14.4, 1.2], [15.4, 1.1], [16, 0.8], [17, 0.5], [18, 0.28], [19, 0.08]];

/** plain stone that the evening lamps reach */
function plain(color: number, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side });
  m.onBeforeCompile = (s) => lamplit(s);
  m.customProgramCacheKey = () => 'core';
  return m;
}

function loft(rings: Ring[], cx: number, cz: number, pos: number[], ix: number[]) {
  const at = pos.length / 3;
  for (const [y, h] of rings) pos.push(cx - h, y, cz + h, cx + h, y, cz + h, cx + h, y, cz - h, cx - h, y, cz - h);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 4; k++) {
    const a = at + i * 4 + k, b = at + i * 4 + ((k + 1) % 4);
    ix.push(a, b, b + 4, a, b + 4, a + 4);
  }
}

export function core(corners: [number, number][]) {
  const pos: number[] = [], ix: number[] = [];
  loft(TOWER, 0, 0, pos, ix);
  for (const [x, z] of corners) loft(CORNER, x, z, pos, ix);
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walls.setIndex(ix);
  const g = walls.toNonIndexed();
  g.computeVertexNormals();
  const mat = plain(0x3f3a33);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  // the terrace floor, over the passage: closes the hollow plinth from above
  const deck = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.5, 22), mat);
  deck.position.set(0.8, 6.45, 0);
  deck.castShadow = true;
  // the two niches beside the entrance, where the standing Buddhas are, and a backing for the pilasters next to them
  const stone = plain(0x5b5247, THREE.BackSide), light = plain(0x7d766a);
  const niches = [-1, 1].flatMap((s) => {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.95, 14, 1, false, Math.PI, Math.PI), stone);
    n.scale.z = 0.76;
    n.position.set(18.02, 2.38, s * 3.3);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.1, 0.9), light);
    back.position.set(17.9, 2.05, s * 4.66);
    return [n, back];
  });
  // the upper chapel over the porch: its walls run down behind the little stupas on the terrace, and its door is a dark recess
  const chapel = new THREE.Mesh(new THREE.BoxGeometry(6, 4.4, 9), plain(0x8b7a61));
  chapel.position.set(10.08, 8.9, 0);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.9).rotateY(Math.PI / 2), plain(0x15120f));
  dark.position.set(13.1, 8.45, 0);
  const group = new THREE.Group();
  group.name = 'core';
  group.add(m, deck, chapel, dark, ...niches);
  return group;
}
