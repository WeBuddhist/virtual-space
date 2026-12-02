import * as THREE from 'three';
import { leafShare, lodLevel, pixelAngle } from '../quality';
import type { Attribute, LodJob, LodResult } from './lod.worker';

// Levels of detail, as games draw a world: what is near in full, what is far with less.
//
// Meshes. Every sizeable mesh of the site gets coarser copies of its geometry, built in a
// worker (lod.worker.ts) once the site has loaded, each knowing how far it strays from
// the original, in metres. Every frame a mesh draws the coarsest copy whose error would
// span no more than a pixel and a half from where the camera is (quality.ts lodLevel):
// walking up to a building it gains its detail before the difference could be seen, and
// small carvings far off drop out altogether. The geometry swaps in place, so the mesh
// keeps its transform, shadows and animation, and raycasts still meet the finest copy.
//
// Leaves. Canopies come in patches (kit/foliage.ts) whose leaves lie in random order; far
// away a patch draws only the first share of them, each larger (quality.ts leafShare).

/** errors the coarser copies are built to, in metres */
const ERRORS = [0.01, 0.025, 0.06, 0.15, 0.4];
/** meshes smaller than this, in triangles of their own and in all (instances included), stay as they are */
const MIN_TRIANGLES = 128;
const MIN_TOTAL = 3000;

/** what kit/foliage.ts puts on each canopy patch */
export interface LeafPatch { total: number; length: number; scale: { value: number } }

interface Entry { mesh: THREE.Mesh; levels: THREE.BufferGeometry[]; errors: number[]; level: number; sphere: THREE.Sphere }
interface Pending { geometry: THREE.BufferGeometry; meshes: { mesh: THREE.Mesh; scale: number }[]; resolve: () => void }

const meshRaycast = THREE.Mesh.prototype.raycast;
const instancedRaycast = THREE.InstancedMesh.prototype.raycast;
const plainCompile = THREE.Material.prototype.onBeforeCompile;

function triangles(g: THREE.BufferGeometry) {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}

/** a mesh whose geometry can be swapped for a simpler one without changing what it is */
function simplifiable(m: THREE.Mesh) {
  if (m.constructor !== THREE.Mesh && m.constructor !== THREE.InstancedMesh) return false; // skinned, splats, lines…
  const mat = m.material;
  if (!mat || Array.isArray(mat)) return false;
  // a shader that moves vertices (swaying leaves, water) needs them where they are
  if ((mat as THREE.ShaderMaterial).isShaderMaterial || mat.onBeforeCompile !== plainCompile) return false;
  const g = m.geometry;
  if (!g?.attributes.position || Object.keys(g.morphAttributes).length || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  if (Object.values(g.attributes).some((a) => (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) return false;
  const copies = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
  return triangles(g) >= MIN_TRIANGLES && triangles(g) * copies >= MIN_TOTAL;
}

/** how much the mesh enlarges its geometry: the error of a copy grows with it */
function worldScale(m: THREE.Mesh) {
  let s = m.matrixWorld.getMaxScaleOnAxis();
  const im = m as THREE.InstancedMesh;
  if (im.isInstancedMesh) {
    const t = new THREE.Matrix4();
    let most = 0;
    for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, t); most = Math.max(most, t.getMaxScaleOnAxis()); }
    s *= most || 1;
  }
  return s;
}

export class Lod {
  /** dev: draw every mesh at this level (as far as it has one), to look at the copies */
  forced: number | null = null;
  private entries: Entry[] = [];
  private patches: { mesh: THREE.InstancedMesh; patch: LeafPatch; sphere: THREE.Sphere }[] = [];
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private readonly eye = new THREE.Vector3();
  private readonly sphere = new THREE.Sphere();

  /**
   * Take on the meshes and canopy patches under `roots`, leaving out subtrees `skip` names
   * and those that opt out with `userData.noLod`. Canopy patches thin from the next frame;
   * mesh copies come from the worker biggest first, each in use as soon as it is built.
   * Resolves once all are in, with numbers for the load log.
   */
  build(roots: THREE.Object3D[], skip: (o: THREE.Object3D) => boolean = () => false) {
    const byGeometry = new Map<THREE.BufferGeometry, Pending['meshes']>();
    const walk = (o: THREE.Object3D) => {
      if (o.userData.noLod || skip(o)) return;
      const patch = o.userData.leaves as LeafPatch | undefined;
      const im = o as THREE.InstancedMesh;
      if (patch && im.isInstancedMesh) {
        if (!im.boundingSphere) im.computeBoundingSphere();
        this.patches.push({ mesh: im, patch, sphere: im.boundingSphere!.clone() });
      } else if ((o as THREE.Mesh).isMesh && o.layers.isEnabled(0) && simplifiable(o as THREE.Mesh)) {
        const m = o as THREE.Mesh;
        const list = byGeometry.get(m.geometry) ?? [];
        list.push({ mesh: m, scale: worldScale(m) });
        byGeometry.set(m.geometry, list);
      }
      for (const c of o.children) walk(c);
    };
    for (const r of roots) { r.updateMatrixWorld(true); walk(r); }

    const copies = (m: THREE.Mesh) => ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    const before = [...byGeometry].reduce((n, [g, ms]) => n + ms.reduce((k, { mesh }) => k + triangles(g) * copies(mesh), 0), 0);
    const none = { meshes: 0, before, finest: before, coarsest: before };
    if (!byGeometry.size) return Promise.resolve(none);
    try {
      this.worker ??= new Worker(new URL('./lod.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      // a browser without module workers draws everything in full, as before
      console.warn('levels of detail unavailable', e);
      return Promise.resolve(none);
    }
    this.worker.onmessage = (e: MessageEvent<LodResult>) => this.receive(e.data);
    this.worker.onerror = (e) => {
      console.warn('levels of detail stopped', e.message);
      for (const id of [...this.pending.keys()]) this.receive({ id, attributes: {}, levels: [] });
    };
    // the largest first: they are what the frame waits on
    const jobs = [...byGeometry].sort(([a], [b]) => triangles(b) - triangles(a));
    let id = 0;
    const done = jobs.map(([geometry, meshes]) => new Promise<void>((resolve) => {
      const g = geometry;
      const attributes: Record<string, Attribute> = {};
      for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
        attributes[name] = { array: a.array as Attribute['array'], itemSize: a.itemSize, normalized: a.normalized };
      }
      // the copies are built to errors in the geometry's own units; the most enlarged mesh decides
      const scale = Math.max(...meshes.map((m) => m.scale)) || 1;
      const job: LodJob = { id: ++id, attributes, index: (g.index?.array as Uint16Array | Uint32Array) ?? null, errors: ERRORS.map((e) => e / scale) };
      this.pending.set(job.id, { geometry: g, meshes, resolve });
      this.worker!.postMessage(job);
    }));
    return Promise.all(done).then(() => {
      this.worker?.terminate();
      this.worker = null;
      const sum = (pick: (e: Entry) => THREE.BufferGeometry) => this.entries.reduce((n, e) => n + triangles(pick(e)) * copies(e.mesh), 0);
      return { meshes: this.entries.length, before, finest: sum((e) => e.levels[0]), coarsest: sum((e) => e.levels[e.levels.length - 1]) };
    });
  }

  private receive(r: LodResult) {
    const p = this.pending.get(r.id);
    if (!p) return;
    this.pending.delete(r.id);
    p.resolve();
    if (!r.levels.length) return; // it could not be built: the mesh stays as it was
    const src = p.geometry;
    if (!src.boundingSphere) src.computeBoundingSphere();
    const attributes = Object.entries(r.attributes).map(([name, a]) => [name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized)] as const);
    const levels = r.levels.map((l, i) => {
      const g = new THREE.BufferGeometry();
      g.name = `${src.name || 'geometry'} lod${i}`;
      for (const [name, a] of attributes) g.setAttribute(name, a);
      g.setIndex(new THREE.BufferAttribute(l.index, 1));
      // every copy keeps the original's bounds: culling stays as it was
      g.boundingSphere = src.boundingSphere!.clone();
      if (src.boundingBox) g.boundingBox = src.boundingBox.clone();
      return g;
    });
    for (const { mesh, scale } of p.meshes) {
      const finest = levels[0];
      if (mesh.raycast === meshRaycast || mesh.raycast === instancedRaycast) {
        const own = mesh.raycast;
        mesh.raycast = function (this: THREE.Mesh, rc, hits) {
          const g = this.geometry;
          this.geometry = finest;
          own.call(this, rc, hits);
          this.geometry = g;
        };
      }
      const im = mesh as THREE.InstancedMesh;
      if (im.isInstancedMesh && !im.boundingSphere) im.computeBoundingSphere();
      const sphere = (im.isInstancedMesh ? im.boundingSphere! : src.boundingSphere!).clone();
      // the welded copy draws exactly as the original did: it takes over at once
      mesh.geometry = finest;
      this.entries.push({ mesh, levels, errors: r.levels.map((l) => l.error * scale), level: 0, sphere });
    }
    // the original is no longer drawn by anything: free its buffers on the GPU
    src.dispose();
  }

  /**
   * Choose each mesh's copy and each canopy patch's share of leaves for this frame's camera.
   * `bufferHeight` is the rendered height in pixels; `finest` draws every mesh in full, for
   * a shadow map that is drawn once and kept.
   */
  update(camera: THREE.PerspectiveCamera, bufferHeight: number, finest = false) {
    const px = pixelAngle(camera.fov, bufferHeight, camera.zoom);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const s = this.sphere;
    for (const e of this.entries) {
      s.copy(e.sphere).applyMatrix4(e.mesh.matrixWorld);
      const d = Math.max(0, s.center.distanceTo(this.eye) - s.radius);
      const level = finest ? 0 : this.forced !== null ? Math.min(this.forced, e.levels.length - 1) : lodLevel(e.errors, d, px, e.level);
      if (level !== e.level) {
        e.level = level;
        e.mesh.geometry = e.levels[level];
      }
    }
    for (const { mesh, patch, sphere } of this.patches) {
      s.copy(sphere).applyMatrix4(mesh.matrixWorld);
      const d = Math.max(0, s.center.distanceTo(this.eye) - s.radius);
      mesh.count = Math.max(1, Math.round(patch.total * leafShare(patch.length, d, px)));
      patch.scale.value = Math.sqrt(patch.total / mesh.count);
    }
  }

  /** for the dev console: how many triangles each mesh is drawing now */
  get stats() {
    const by = new Map<number, number>();
    for (const e of this.entries) by.set(e.level, (by.get(e.level) ?? 0) + 1);
    return { meshes: this.entries.length, patches: this.patches.length, byLevel: Object.fromEntries(by) };
  }
}
