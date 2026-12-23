import * as THREE from 'three';
import { STEPPING, type Avatar } from './avatar';
import type { Box2, Cushion, World } from './world';
import { MERGED_LAYER } from './kit/merge';

// matched to the captured walk cycle so the feet do not slide
const SPEED = 1.5;
/** holding Shift; matched to the stride of the run clip (avatar.ts) */
const RUN_SPEED = 2.3;
/** holding C; matched to the stride of the crouching walk */
const CROUCH_SPEED = 0.6;
/** how much lower the orbit camera aims while crouching, metres */
const CROUCH_DROP = 0.28;

/**
 * how the visitor moves, as in most games: hold Shift to run, hold C to crouch (crouching
 * wins). On a touch screen, a finger held on the ground runs there (HOLD_MS).
 */
export type Gait = 'walk' | 'run' | 'crouch';

/**
 * How long a finger rests on the ground, in milliseconds, before the avatar runs to it
 * instead of waiting for the finger to lift and walking: a tap walks, a hold runs. While
 * the finger stays down, sliding it steers the run; lifted, the avatar runs on to where it
 * left the ground. A finger that moves before then is a swipe, and looks around as before.
 */
export const HOLD_MS = 300;

// Space jumps: half a metre up, half a second in the air. Gravity is game-strong rather
// than real, so the hop feels snappy instead of floaty.
export const JUMP_HEIGHT = 0.5;
const GRAVITY = 16;
const JUMP_SPEED = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);

/** a jump: height above the ground under gravity; the visitor's and every remote avatar's */
export class Hop {
  lift = 0;
  private v = 0;
  get airborne() { return this.lift > 0 || this.v > 0; }
  /** leave the ground; false if already in the air */
  start() {
    if (this.airborne) return false;
    this.v = JUMP_SPEED;
    return true;
  }
  /** advance by dt seconds and return the height above the ground */
  update(dt: number) {
    if (!this.airborne) return 0;
    // the exact step under constant gravity, so the height doesn't depend on the frame rate
    this.lift = Math.max(0, this.lift + this.v * dt - 0.5 * GRAVITY * dt * dt);
    this.v -= GRAVITY * dt;
    if (this.lift === 0) this.v = 0;
    return this.lift;
  }
}
const RADIUS = 0.22;
/**
 * The third-person camera never drops below just over the head's height, so it looks level
 * or down at the avatar, never up at the sky (the eyes view is for looking up).
 */
const ORBIT_MIN_PITCH = 0.04;
const ORBIT_MAX_PITCH = 1.2;
/** how far out the third-person camera may zoom, metres */
const ORBIT_MAX_DIST = 14;
/** mouse-look in the eyes view, radians per pixel of mouse movement */
const LOOK_SPEED = 0.0022;
/** how close the orbit camera comes to a wall or roof; under RADIUS, so the avatar is never inside one */
const CAM_CLEAR = 0.18;

export interface PlayerEvents {
  onCushion(c: Cushion): void;
  onBurner(): void;
  /** a notice board of what is on was clicked */
  onBoard?(): void;
  onMoveStart(): void;
}

/**
 * Third-person controller: the camera orbits behind the avatar, level or above it. Zooming
 * all the way in (or `setEyes(true)`) switches to the avatar's own eyes, where the gaze turns
 * a full 360° and up to the sky: with a mouse, the mouse steers it (the pointer is locked,
 * a click acts on what is under the centre dot, and Esc leaves); on a touch screen, dragging.
 */
export class Player {
  yaw = Math.PI;            // avatar facing (+z local) → world yaw; PI faces the hall
  camYaw = 0;               // camera orbit angle around the avatar; in eyes view, the gaze is the opposite way
  camPitch = 0.32;
  camDist = 3.6;
  eyes = false;
  /** gaze pitch in eyes view: positive looks up */
  lookPitch = 0;
  onEyes: (on: boolean) => void = () => {};
  /** the mouse is captured for looking (eyes view on a desktop), or let go */
  onMouseLook: (locked: boolean) => void = () => {};
  /** the mouse steers the gaze: the pointer is locked to the canvas */
  get mouseLook() { return document.pointerLockElement === this.el; }
  /** whether the mouse has steered the gaze since the eyes view began (losing that means Esc) */
  private hadMouseLook = false;
  /** while seated: what the visitor faces; the orbit camera raises its aim toward it */
  focus: THREE.Vector3 | null = null;
  target: THREE.Vector3 | null = null;
  /** from the keys held this frame; it applies to clicked walks too */
  gait: Gait = 'walk';
  /** the walk under way is a run: a finger held on the ground asked for it */
  private running = false;
  /** a finger resting on the ground: once held HOLD_MS it runs there, and steers while it stays */
  private hold: { id: number; timer: ReturnType<typeof setTimeout> | null; steering: boolean } | null = null;
  /** the last pointer down was a finger or pen, not a mouse */
  private touched = false;
  /** 0…1, eases the camera down while crouched */
  private duck = 0;
  private hop = new Hop();
  private keys = new Set<string>();
  private marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private ray = new THREE.Raycaster();
  private pointers = new Map<number, { x: number; y: number }>();
  private dragDist = 0;
  private pinchStart = 0;
  private arrive: (() => void) | null = null;
  enabled = true;

  constructor(
    readonly avatar: Avatar,
    readonly camera: THREE.PerspectiveCamera,
    readonly world: World,
    readonly el: HTMLElement,
    readonly events: PlayerEvents,
  ) {
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.22, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    world.scene.add(this.marker);
    this.camYaw = this.yaw + Math.PI;
    this.bind();
  }

  get position() { return this.avatar.root.position; }
  get airborne() { return this.hop.airborne; }

  /** jump from the ground (Space); false while already in the air */
  jump() {
    return this.enabled && this.hop.start();
  }

  /** walk to `p` (run, with `run`), then `onArrive` */
  walkTo(p: THREE.Vector3, onArrive?: () => void, run = false) {
    this.aim(p, onArrive, run);
    this.events.onMoveStart();
  }

  /** where the walk under way goes now (a held finger moving it along does not start a new one) */
  private aim(p: THREE.Vector3, onArrive?: () => void, run = false) {
    this.target = p.clone();
    this.arrive = onArrive ?? null;
    this.running = run;
    this.marker.position.set(p.x, this.world.groundHeight(p.x, p.z) + 0.03, p.z);
    this.marker.visible = !onArrive;
  }

  stop() {
    this.target = null;
    this.arrive = null;
    this.running = false;
    this.marker.visible = false;
  }

  /** a mouse, as opposed to a touch screen: the eyes view then locks the pointer for looking */
  private get hasMouse() { return matchMedia('(pointer: fine)').matches; }

  /** capture the mouse for looking; it needs a click or key press to have just happened */
  lockMouse() {
    if (!this.eyes || !this.hasMouse || this.mouseLook) return;
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {}); // refused (no click just before): the next click on the view asks again
    } catch { /* pointer lock unavailable: dragging still looks around */ }
  }

  private bind() {
    const el = this.el;
    document.addEventListener('pointerlockchange', () => {
      const locked = this.mouseLook;
      if (locked) this.hadMouseLook = true;
      // the mouse let go of the view in the eyes view (Esc, or the window lost focus): leave it
      else if (this.eyes && this.hadMouseLook) this.setEyes(false);
      this.onMouseLook(locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.mouseLook) return;
      // move the mouse right to turn right, up to look up
      this.camYaw -= e.movementX * LOOK_SPEED;
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - e.movementY * LOOK_SPEED, -1.35, 1.35);
    });
    el.addEventListener('pointerdown', (e) => {
      // in the eyes view, a click on the view first captures the mouse for looking
      if (this.eyes && e.pointerType === 'mouse' && !this.mouseLook && this.hasMouse) {
        this.lockMouse();
        return;
      }
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragDist = 0;
      this.touched = e.pointerType !== 'mouse';
      if (this.pointers.size === 2) {
        this.pinchStart = this.pinchDistance();
        // a second finger pinches: the first one no longer steers (a run under way goes on)
        this.endHold();
      } else if (this.pointers.size === 1 && this.touched && this.enabled) {
        const id = e.pointerId;
        this.endHold();
        this.hold = { id, steering: false, timer: setTimeout(() => this.held(id), HOLD_MS) };
      }
    });
    el.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const d = this.pinchDistance();
        if (this.pinchStart > 0) this.zoom((this.pinchStart - d) * 0.01);
        this.pinchStart = d;
        this.dragDist = 99;
        return;
      }
      this.dragDist += Math.abs(dx) + Math.abs(dy);
      const hold = this.hold;
      if (hold?.id === e.pointerId && hold.steering) {
        // the held finger steers the run; it does not turn the view
        const hit = this.hitAt(e.clientX, e.clientY, true);
        if (hit && this.enabled) this.aim(hit.point, undefined, true);
        return;
      }
      // moving before the hold counts is a swipe: it looks around, as before
      if (hold && this.dragDist > 4) this.endHold();
      if (this.dragDist > 4) {
        if (this.eyes) {
          // drag the world: dragging left turns the gaze right, dragging down looks up
          this.camYaw += dx * 0.0032;
          this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + dy * 0.003, -1.35, 1.35);
        } else {
          this.camYaw -= dx * 0.006;
          // down to level with the head at the lowest: the third-person view never looks up
          this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, ORBIT_MIN_PITCH, ORBIT_MAX_PITCH);
        }
      }
    });
    const up = (e: PointerEvent) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      const hold = this.hold;
      if (hold?.id === e.pointerId) {
        this.endHold();
        // a held finger lifted: the run goes on to where it left the ground
        if (hold.steering) return;
      }
      if (this.pointers.size === 0 && this.dragDist <= 4 && this.enabled) this.pick(e);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', (e) => {
      this.pointers.delete(e.pointerId);
      if (this.hold?.id === e.pointerId) this.endHold();
    });
    // a finger held on the view is a run, not a request for the browser's menu
    el.addEventListener('contextmenu', (e) => { if (this.touched) e.preventDefault(); });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY * 0.003); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,dialog[open]')) return;
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** the finger has rested HOLD_MS: on the ground, it runs there */
  private held(id: number) {
    const hold = this.hold;
    if (!hold || hold.id !== id) return;
    hold.timer = null;
    const at = this.pointers.get(id);
    const hit = at && this.pointers.size === 1 && this.dragDist <= 4 && this.enabled ? this.hitAt(at.x, at.y) : undefined;
    // only the ground: a cushion, the burner or a board held acts when the finger lifts, as a tap does
    if (!hit || hit.object.userData.burner || hit.object.userData.board || hit.object.userData.cushion !== undefined) {
      this.hold = null;
      return;
    }
    hold.steering = true;
    this.walkTo(hit.point, undefined, true);
  }

  private endHold() {
    if (this.hold?.timer) clearTimeout(this.hold.timer);
    this.hold = null;
  }

  private pinchDistance() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private zoom(delta: number) {
    // zooming in past the closest orbit steps into the avatar's eyes; zooming out steps back
    if (this.eyes) {
      if (delta > 0.02) this.setEyes(false);
      return;
    }
    if (delta < 0 && this.camDist <= 1.6 + 1e-3) return this.setEyes(true);
    this.camDist = THREE.MathUtils.clamp(this.camDist + delta * this.camDist, 1.6, ORBIT_MAX_DIST);
  }

  setEyes(on: boolean) {
    if (on === this.eyes) return;
    this.eyes = on;
    this.hadMouseLook = false;
    this.lookPitch = on ? -this.camPitch * 0.4 : 0;
    this.avatar.root.visible = !on;
    if (!on) {
      this.camDist = 1.8;
      if (this.mouseLook) document.exitPointerLock();
    }
    this.onEyes(on);
    // with a mouse, it steers the gaze straight away (when a click or key brought the eyes view)
    if (on) this.lockMouse();
  }

  /** what is under a point of the view: the burner, a board, a cushion or the ground (with `ground`, only the ground) */
  private hitAt(x: number, y: number, ground = false): THREE.Intersection | undefined {
    const rect = this.el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    // floors merged for drawing still answer clicks from their originals
    this.ray.layers.enable(MERGED_LAYER);
    const targets = ground ? this.world.floor : [this.world.burner, ...this.world.boards, ...this.world.cushions.map((c) => c.mesh), ...this.world.floor];
    return this.ray.intersectObjects(targets, true)[0];
  }

  private pick(e: PointerEvent) {
    const rect = this.el.getBoundingClientRect();
    // with the mouse captured, what is under the centre dot
    const [cx, cy] = this.mouseLook ? [rect.left + rect.width / 2, rect.top + rect.height / 2] : [e.clientX, e.clientY];
    const hit = this.hitAt(cx, cy);
    if (!hit) return;
    if (hit.object.userData.burner) return this.events.onBurner();
    if (hit.object.userData.board && this.events.onBoard) return this.events.onBoard();
    const ci = hit.object.userData.cushion;
    if (ci !== undefined) return this.events.onCushion(this.world.cushions[ci]);
    this.walkTo(hit.point);
  }

  /** how far (0…1) along look → cam the camera gets before it enters a camera solid */
  private cameraReach(look: THREE.Vector3, cam: THREE.Vector3) {
    let reach = 1;
    for (const b of this.world.site.cameraSolids ?? []) {
      // slab test of the segment against the box, grown by the camera's clearance
      let t0 = 0, t1 = 1;
      for (const [p, q, lo, hi] of [
        [look.x, cam.x, b.x0 - CAM_CLEAR, b.x1 + CAM_CLEAR],
        [look.z, cam.z, b.z0 - CAM_CLEAR, b.z1 + CAM_CLEAR],
        [look.y, cam.y, (b.y0 ?? -Infinity) - CAM_CLEAR, (b.y1 ?? Infinity) + CAM_CLEAR],
      ]) {
        const d = q - p;
        if (Math.abs(d) < 1e-9) {
          if (p < lo || p > hi) t0 = Infinity;
          continue;
        }
        const a = (lo - p) / d, c = (hi - p) / d;
        t0 = Math.max(t0, Math.min(a, c));
        t1 = Math.min(t1, Math.max(a, c));
      }
      // a box the avatar already stands in (it can't, by the colliders) is ignored
      if (t0 < t1 && t0 > 0) reach = Math.min(reach, t0);
    }
    return reach;
  }

  private blocked(x: number, z: number, boxes: Box2[]) {
    for (const b of boxes) {
      if (x > b.x0 - RADIUS && x < b.x1 + RADIUS && z > b.z0 - RADIUS && z < b.z1 + RADIUS) return true;
    }
    return false;
  }

  /** returns true while the avatar is walking */
  update(dt: number): boolean {
    const pos = this.position;
    const move = new THREE.Vector3();
    const k = this.keys;
    this.gait = !this.enabled ? 'walk' : k.has('c') ? 'crouch' : k.has('shift') || (this.running && this.target) ? 'run' : 'walk';
    if (this.enabled) {
      const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
      const side = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
      if (fwd || side) {
        if (this.target) this.stop();
        // camera-relative: forward is away from the camera
        const f = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        const r = new THREE.Vector3(-f.z, 0, f.x);
        move.addScaledVector(f, fwd).addScaledVector(r, side).normalize();
        // (a jump has already left any practice, so steering in the air starts nothing)
        if (!STEPPING.has(this.avatar.currentPose) && !this.hop.airborne) this.events.onMoveStart();
      }
    }
    if (!move.lengthSq() && this.target) {
      const to = this.target.clone().sub(pos).setY(0);
      if (to.length() < 0.08) {
        const done = this.arrive;
        this.stop();
        done?.();
      } else {
        move.copy(to.normalize());
      }
    }
    let walking = false;
    if (move.lengthSq()) {
      const speed = this.gait === 'run' ? RUN_SPEED : this.gait === 'crouch' ? CROUCH_SPEED : SPEED;
      const step = speed * Math.min(dt, 0.05);
      const nx = pos.x + move.x * step, nz = pos.z + move.z * step;
      // axis-separated sliding against obstacles
      if (!this.blocked(nx, pos.z, this.world.colliders)) pos.x = nx;
      if (!this.blocked(pos.x, nz, this.world.colliders)) pos.z = nz;
      this.world.clampToBounds(pos);
      const want = Math.atan2(move.x, move.z);
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += diff * Math.min(1, dt * 12);
      walking = true;
      this.focus = null;
      if (this.target && this.blocked(pos.x + move.x * 0.05, pos.z + move.z * 0.05, this.world.colliders) && this.stuck(pos)) this.stop();
    }
    // the feet follow the ground (eased over steps), and a jump rides on top of that
    const base = pos.y - this.hop.lift;
    const lift = this.hop.update(Math.min(dt, 0.05));
    pos.y = base + (this.world.groundHeight(pos.x, pos.z) - base) * Math.min(1, dt * 14) + lift;
    this.avatar.root.rotation.y = this.yaw;
    this.avatar.speed = walking ? 1 : 0;
    this.updateCamera(dt);
    this.marker.material.opacity = 0.45 + Math.sin(performance.now() / 200) * 0.25;
    return walking;
  }

  private last = new THREE.Vector3();
  private stuckFor = 0;
  private stuck(pos: THREE.Vector3) {
    this.stuckFor = pos.distanceToSquared(this.last) < 1e-6 ? this.stuckFor + 1 : 0;
    this.last.copy(pos);
    return this.stuckFor > 20;
  }

  /** place the camera behind the avatar immediately, without easing in */
  snapCamera() {
    this.updateCamera(Infinity);
  }

  private eyePos = new THREE.Vector3();
  private gaze = new THREE.Vector3();
  private updateCamera(dt: number) {
    if (this.eyes) {
      // the camera rides the head bone, smoothed so bows and steps don't jolt the view
      this.avatar.root.updateMatrixWorld(true);
      this.avatar.eyes(this.eyePos);
      this.camera.position.lerp(this.eyePos, 1 - Math.exp(-dt * 12));
      const c = Math.cos(this.lookPitch);
      this.gaze.set(-Math.sin(this.camYaw) * c, Math.sin(this.lookPitch), -Math.cos(this.camYaw) * c).add(this.camera.position);
      this.camera.lookAt(this.gaze);
      return;
    }
    const p = this.position;
    const pose = this.avatar.currentPose;
    this.duck += ((pose === 'crouch' || pose === 'crouchWalk' ? 1 : 0) - this.duck) * Math.min(1, dt * 8);
    const look = new THREE.Vector3(p.x, p.y + 0.9 - CROUCH_DROP * this.duck, p.z);
    if (this.focus) look.y += (this.focus.y - look.y) * 0.6;
    // level with the head at the lowest, so the view never tilts up (whatever set camPitch)
    const orbit = THREE.MathUtils.clamp(this.camPitch, ORBIT_MIN_PITCH, ORBIT_MAX_PITCH);
    const off = new THREE.Vector3(
      Math.sin(this.camYaw) * Math.cos(orbit),
      Math.sin(orbit),
      Math.cos(this.camYaw) * Math.cos(orbit),
    ).multiplyScalar(this.camDist);
    const want = look.clone().add(off);
    want.y = Math.max(want.y, 0.3);
    this.camera.position.lerp(want, 1 - Math.exp(-dt * 10));
    // walls and roofs pull the camera in at once; it eases back out as they clear
    const reach = this.cameraReach(look, this.camera.position);
    if (reach < 1) this.camera.position.lerp(look, 1 - reach);
    this.camera.lookAt(look);
  }
}
