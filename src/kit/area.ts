import * as THREE from 'three';
import type { Box2 } from '../rooms/types';

// Phones get a smaller area round each temple's heart (Site.area): scenery beyond it is not
// built, or is removed before it is drawn, and visitors walk only within it. Everything
// visitors share (seats, offering spots, the burner, the circumambulation path) stays inside
// and in place, so a phone and a desktop in the same room still see each other sit in the
// same seats. Desktops get the whole site.

/** scenery this far beyond a small area's edge still stands, so the edge isn't bare */
export const AREA_MARGIN = 6;

/** `?area=small` or `?area=full`; otherwise a touch screen whose short side is a phone's or a small tablet's */
export function wantsSmallArea(): boolean {
  const q = new URLSearchParams(location.search).get('area');
  if (q === 'small' || q === 'full') return q === 'small';
  return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 900;
}

/** within the area grown by `margin` metres; with no area, everywhere is */
export function inArea(area: Box2 | undefined, x: number, z: number, margin = 0) {
  return !area || (x >= area.x0 - margin && x <= area.x1 + margin && z >= area.z0 - margin && z <= area.z1 + margin);
}

/** where a drawable sits in the world, or null if it cannot say (it is then kept) */
function worldSphere(o: THREE.Object3D, out: THREE.Sphere): THREE.Sphere | null {
  try {
    const sprite = o as THREE.Sprite;
    if (sprite.isSprite) return out.set(o.getWorldPosition(new THREE.Vector3()), Math.max(o.scale.x, o.scale.y));
    const mesh = o as THREE.Mesh & { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?: () => void };
    const own = (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh;
    if (own) {
      if (!mesh.boundingSphere) mesh.computeBoundingSphere?.();
      return mesh.boundingSphere ? out.copy(mesh.boundingSphere).applyMatrix4(o.matrixWorld) : null;
    }
    const g = mesh.geometry;
    if (!g?.attributes?.position) return null;
    if (!g.boundingSphere) g.computeBoundingSphere();
    return g.boundingSphere && Number.isFinite(g.boundingSphere.radius) ? out.copy(g.boundingSphere).applyMatrix4(o.matrixWorld) : null;
  } catch {
    return null;
  }
}

export interface Trimmed { objects: number; lights: number; triangles: number }

/**
 * Remove from the scene whatever lies wholly outside the area grown by `margin`: meshes,
 * instanced meshes, sprites, point and spot lights, and groups left with nothing inside.
 * `keep` protects objects that must stay wherever they are.
 */
export function trimToArea(roots: THREE.Object3D[], area: Box2, margin: number, keep: (o: THREE.Object3D) => boolean): Trimmed {
  const box = new THREE.Box3(
    new THREE.Vector3(area.x0 - margin, -Infinity, area.z0 - margin),
    new THREE.Vector3(area.x1 + margin, Infinity, area.z1 + margin),
  );
  const sphere = new THREE.Sphere(), p = new THREE.Vector3();
  const gone: THREE.Object3D[] = [];
  const stats: Trimmed = { objects: 0, lights: 0, triangles: 0 };
  const count = (o: THREE.Object3D) => o.traverse((c) => {
    const g = (c as THREE.Mesh).geometry;
    if (!(c as THREE.Mesh).isMesh || !g?.attributes?.position) return;
    stats.triangles += ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((c as THREE.InstancedMesh).isInstancedMesh ? (c as THREE.InstancedMesh).count : 1);
  });

  /** true if the object and all of its children lie outside, so its parent may drop it whole */
  function outside(o: THREE.Object3D): boolean {
    if (keep(o)) return false;
    let self: boolean;
    const light = o as THREE.PointLight | THREE.SpotLight;
    if ((light as THREE.PointLight).isPointLight || (light as THREE.SpotLight).isSpotLight) self = !box.containsPoint(o.getWorldPosition(p));
    else if ((o as THREE.Light).isLight) self = false;
    else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) {
      const s = worldSphere(o, sphere);
      self = !!s && !box.intersectsSphere(s);
    } else self = o.children.length > 0; // a group holds nothing of its own; an empty marker stays
    const outs = o.children.map((c) => outside(c));
    if (self && outs.every(Boolean)) return true;
    o.children.forEach((c, i) => { if (outs[i]) gone.push(c); });
    return false;
  }

  for (const root of roots) {
    root.updateMatrixWorld(true);
    if (outside(root)) gone.push(root);
  }
  for (const o of gone) {
    count(o);
    o.traverse((c) => { if ((c as THREE.Light).isLight) stats.lights++; });
    stats.objects++;
    o.removeFromParent();
  }
  return stats;
}

/** whether the object is still part of the scene graph rooted at `scene` */
export function attached(o: THREE.Object3D, scene: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === scene) return true;
  return false;
}
