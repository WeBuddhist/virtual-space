import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, Player } from '../src/player';
import type { Avatar } from '../src/avatar';
import type { World } from '../src/world';

// The player listens to pointer events on the view; here a stand-in view gets them by hand,
// with the camera looking down on a flat ground and one cushion lying on it.

class View extends EventTarget {
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 } as DOMRect; }
}

function setup() {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { pointerLockElement: null }));
  vi.stubGlobal('window', new EventTarget());
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100);
  camera.position.set(0, 8, 8);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2));
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.8));
  cushion.position.set(3, 0.1, 0);
  cushion.userData.cushion = 0;
  // a notice board standing on the ground
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.1));
  board.position.set(-3, 1.2, 0);
  board.userData.board = true;
  for (const m of [ground, cushion, board]) m.updateMatrixWorld();
  const world = {
    scene: new THREE.Scene(), floor: [ground], cushions: [{ mesh: cushion }], burner: new THREE.Object3D(), boards: [board],
    colliders: [], site: { cameraSolids: [] }, groundHeight: () => 0, clampToBounds: () => {},
  } as unknown as World;
  const avatar = { root: new THREE.Group(), currentPose: 'idle', speed: 0, eyes() {} } as unknown as Avatar;
  const events = { onCushion: vi.fn(), onBurner: vi.fn(), onBoard: vi.fn(), onMoveStart: vi.fn() };
  const view = new View();
  const player = new Player(avatar, camera, world, view as unknown as HTMLElement, events);
  /** where a point of the ground is on the view */
  const screen = (x: number, z: number) => {
    const v = new THREE.Vector3(x, 0, z).project(camera);
    return { clientX: (v.x + 1) * 400, clientY: (1 - v.y) * 300 };
  };
  const send = (type: string, at: { clientX: number; clientY: number }, pointerType = 'touch', pointerId = 1) =>
    view.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId, pointerType, ...at }));
  return { player, events, screen, send, view, camera };
}

describe('on a touch screen, a tap walks and a hold runs', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => { vi.useFakeTimers(); t = setup(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('walks to where a tap lands', () => {
    const a = t.screen(1, 2);
    t.send('pointerdown', a);
    vi.advanceTimersByTime(100);
    t.send('pointerup', a);
    expect(t.player.target!.x).toBeCloseTo(1, 1);
    expect(t.player.target!.z).toBeCloseTo(2, 1);
    t.player.update(0.05);
    expect(t.player.gait).toBe('walk');
  });

  it('runs to where a finger rests on the ground, without waiting for it to lift', () => {
    const a = t.screen(-2, 1);
    t.send('pointerdown', a);
    vi.advanceTimersByTime(HOLD_MS - 10);
    expect(t.player.target).toBeNull();
    vi.advanceTimersByTime(10);
    expect(t.player.target!.x).toBeCloseTo(-2, 1);
    expect(t.player.target!.z).toBeCloseTo(1, 1);
    expect(t.events.onMoveStart).toHaveBeenCalledTimes(1);
    const from = t.player.position.clone();
    t.player.update(0.05);
    expect(t.player.gait).toBe('run');
    // faster than a walk (1.5 m/s) covers in the same time
    expect(t.player.position.distanceTo(from)).toBeGreaterThan(1.5 * 0.05 * 1.3);
  });

  it('steers the run while the finger stays down, and does not turn the view', () => {
    t.send('pointerdown', t.screen(-2, 1));
    vi.advanceTimersByTime(HOLD_MS);
    const yaw = t.player.camYaw, pitch = t.player.camPitch;
    t.send('pointermove', t.screen(0, 3));
    t.send('pointermove', t.screen(2, 4));
    expect(t.player.target!.x).toBeCloseTo(2, 1);
    expect(t.player.target!.z).toBeCloseTo(4, 1);
    expect([t.player.camYaw, t.player.camPitch]).toEqual([yaw, pitch]);
    // steering moves the one run along; it does not start a new walk each time
    expect(t.events.onMoveStart).toHaveBeenCalledTimes(1);
  });

  it('runs on to where the finger left the ground, then walks again', () => {
    t.send('pointerdown', t.screen(-2, 1));
    vi.advanceTimersByTime(HOLD_MS);
    const b = t.screen(1, 1);
    t.send('pointermove', b);
    t.send('pointerup', b);
    expect(t.player.target!.x).toBeCloseTo(1, 1);
    t.player.update(0.05);
    expect(t.player.gait).toBe('run');
    for (let i = 0; i < 200 && t.player.target; i++) t.player.update(0.05);
    expect(t.player.target).toBeNull();
    expect(t.player.position.x).toBeCloseTo(1, 0);
    t.player.update(0.05);
    expect(t.player.gait).toBe('walk');
  });

  it('looks around when the finger moves before the hold counts', () => {
    const a = t.screen(0, 0);
    t.send('pointerdown', a);
    vi.advanceTimersByTime(100);
    const yaw = t.player.camYaw;
    t.send('pointermove', { clientX: a.clientX + 40, clientY: a.clientY });
    vi.advanceTimersByTime(HOLD_MS * 2);
    t.send('pointerup', { clientX: a.clientX + 40, clientY: a.clientY });
    expect(t.player.target).toBeNull();
    expect(t.player.camYaw).not.toBe(yaw);
  });

  it('acts on a cushion held as on one tapped: it sits there when the finger lifts', () => {
    const c = t.screen(3, 0);
    t.send('pointerdown', c);
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(t.player.target).toBeNull();
    t.send('pointerup', c);
    expect(t.events.onCushion).toHaveBeenCalledTimes(1);
  });

  it('reads the notice board when it is tapped, or held and let go', () => {
    // the board's face is above the ground: aim at its middle
    const mid = new THREE.Vector3(-3, 1.2, 0).project(t.camera);
    const face = { clientX: (mid.x + 1) * 400, clientY: (1 - mid.y) * 300 };
    t.send('pointerdown', face);
    t.send('pointerup', face);
    expect(t.events.onBoard).toHaveBeenCalledTimes(1);
    t.send('pointerdown', face);
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(t.player.target).toBeNull();
    t.send('pointerup', face);
    expect(t.events.onBoard).toHaveBeenCalledTimes(2);
  });

  it('stops steering when a second finger comes down to pinch; the run goes on', () => {
    t.send('pointerdown', t.screen(-2, 1));
    vi.advanceTimersByTime(HOLD_MS);
    t.send('pointerdown', t.screen(2, 2), 'touch', 2);
    t.send('pointermove', t.screen(2, 4));
    expect(t.player.target!.x).toBeCloseTo(-2, 1);
    t.player.update(0.05);
    expect(t.player.gait).toBe('run');
  });

  it("keeps the browser's long-press menu away from a held finger", () => {
    const a = t.screen(0, 0);
    t.send('pointerdown', a);
    const menu = new Event('contextmenu', { cancelable: true });
    t.view.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('leaves the mouse as it was: a click held down still walks when let go', () => {
    const a = t.screen(1, 2);
    t.send('pointerdown', a, 'mouse');
    vi.advanceTimersByTime(HOLD_MS * 3);
    expect(t.player.target).toBeNull();
    t.send('pointerup', a, 'mouse');
    expect(t.player.target!.x).toBeCloseTo(1, 1);
    t.player.update(0.05);
    expect(t.player.gait).toBe('walk');
  });
});
