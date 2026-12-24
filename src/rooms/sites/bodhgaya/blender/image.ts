import * as THREE from 'three';
import { withSpark } from '../../../../kit/splat';

// The image in the sanctum is the one of the present room: the Gaussian splat made from a
// photograph of the real statue (see ../shrine.ts). It carries its own halo and robe, so the
// Blender model gives only the case it sits in. No other figure ever stands in for it: while it
// loads, and from afar, it is a flat picture of itself.

/** where it sits: the gold seat of the throne, facing the door (+x) */
const SEAT = { x: 0.6, y: 1.2, z: 0 }, SIZE = 1.95;
/** the outer door of the passage, the narrowest place on the way in: how far along, half its width */
const DOOR = { x: 15.4, half: 0.9 };
/** the line from one knee of the image past the opposite door post: how it opens with the distance */
const OPENS = (DOOR.half + 1.25) / (DOOR.x - 1.7);

/** can the image be seen from here? Only from inside, or in line with the open doors */
export function inSight(x: number, z: number) {
  if (x < 0.5) return false;
  return Math.abs(z) < (x < DOOR.x - 1.2 ? 2.6 : DOOR.half + Math.max(0, x - DOOR.x) * OPENS);
}

/** the soft shade under the robe */
function shade() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, fade = g.createRadialGradient(64, 64, 30, 64, 64, 64);
  fade.addColorStop(0, 'rgba(20,8,2,.85)');
  fade.addColorStop(0.72, 'rgba(20,8,2,.6)');
  fade.addColorStop(1, 'rgba(20,8,2,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.36 * SIZE, 1.36 * SIZE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.set(SEAT.x, SEAT.y + 0.006, SEAT.z);
  m.renderOrder = -1; // before the splat, which leaves no depth: after it, the shade would lie over the robe
  return m;
}

/** the robe's hem hangs a hand's breadth clear of the seat in front: a cushion in its shade fills it */
function cushion() {
  const [w, back, front, r] = [0.96, -0.5, 0.9, 0.3], s = new THREE.Shape();
  s.moveTo(-w + r, back).lineTo(w - r, back).quadraticCurveTo(w, back, w, back + r).lineTo(w, front - r).quadraticCurveTo(w, front, w - r, front)
    .lineTo(-w + r, front).quadraticCurveTo(-w, front, -w, front - r).lineTo(-w, back + r).quadraticCurveTo(-w, back, -w + r, back);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 6 });
  const m = new THREE.Mesh(g.rotateX(Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a1405 }));
  m.position.set(SEAT.x, SEAT.y + 0.12, SEAT.z);
  return m;
}

/** nearer than this (metres along the way in) the image is drawn as itself, farther off as a flat picture of itself */
export const NEAR = 21;
/** the picture: just before the knees, drawn as seen from the change-over (the same numbers are in the script that draws it, web/farbuddha.py) */
const FLAT = { x: 1.86, size: 2.72, low: 1.1 };

/** the same image, drawn flat: a quarter of a million points would be a waste on a thing a thumb high */
async function flat() {
  const map = await new THREE.TextureLoader().loadAsync('/models/mahabodhi/buddha-far.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(FLAT.size, FLAT.size).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  m.name = 'great buddha, from afar';
  m.position.set(FLAT.x, FLAT.low + FLAT.size / 2, SEAT.z);
  return m;
}

/** the image: `seen` resolves when its picture is there for whoever arrives at the gate, `nearBy` fetches the image itself */
export function greatBuddha(scene: THREE.Scene, root: THREE.Object3D) {
  let far: THREE.Object3D | null = null, near: THREE.Object3D | null = null;
  const at = new THREE.Vector3();
  scene.onBeforeRender = (_r, _s, camera) => {
    at.setFromMatrixPosition(camera.matrixWorld);
    const seen = inSight(at.x, at.z), close = !!near && (at.x < NEAR || !far);
    if (near) near.visible = seen && close;
    if (far) far.visible = seen && !close;
  };
  root.add(shade(), cushion());
  return {
    seen: flat().then((m) => { far = m; root.add(m); }),
    nearBy: () => withSpark(async ({ SplatMesh }) => {
      const splat = new SplatMesh({ url: '/models/statues/bodhgaya.spz' });
      splat.name = 'great buddha';
      splat.position.set(SEAT.x, SEAT.y - 0.01, SEAT.z);
      splat.rotation.y = Math.PI / 2;
      splat.scale.setScalar(SIZE);
      await splat.initialized;
      near = splat;
      root.add(splat);
    }),
  };
}
