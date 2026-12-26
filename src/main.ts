import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { FLOWER_IDS, type FlowerId } from '../shared/offerings';
import { FLOWERS, flowerCanvas, Offerings } from './offerings';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import './style.css';
import { applyDom, getLang, onLangChange, pick, setLang, t, type Key } from './i18n';
import { ROOM_CAPACITY, TEMPLE_IDS, parseRoom, roomId, INSTANCES_PER_TEMPLE } from '../shared/rooms';
import { TEMPLES } from './rooms';
import { wantsEarlier } from './rooms/sites/bodhgaya/which';
import { activeService, isDay, templeClock } from './rooms/clock';
import type { BowStyle } from './rooms/types';
import { buildWorld, type Cushion } from './world';
import { loadedPhotos, photosPending } from './kit/textures';
import { statuesPending } from './kit/statue';
import { MERGED_LAYER, mergeStatic } from './kit/merge';
import { Lod } from './kit/lod';
import { lampsOnlyWhereTheyReach } from './kit/lights';
import { wantsSmallArea } from './kit/area';
import { withSpark } from './kit/splat';
import { Avatar, BOW_SECONDS, DEFAULT_LOOK, PALMS_SECONDS, STEPPING, type Pose } from './avatar';
import { QualityGovernor, pixelRatioSteps, shadowDue, startStep } from './quality';
import { Hop, Player } from './player';
import { savedChoice, wardrobe } from './wardrobe';
import { siteMap } from './map';
import { isDress, isWho, type DressId } from '../shared/looks';
import { Net, fetchRoomCounts, type NetPose, type ServerMsg, type Visitor } from './net';
import { AudioEngine, type Bus } from './audio';
import { InstrumentStage, Mala } from './overlays';
import { accountUi } from './account';
import { session } from './session';
import { NoticeBoard } from './noticeboard';
import { eventsUi } from './events-ui';

const NAMES = [
  { en: 'Quiet Cloud', bo: 'ཞི་བའི་སྤྲིན།' }, { en: 'Gentle Wind', bo: 'དལ་བའི་རླུང་།' },
  { en: 'Warm Sunlight', bo: 'དྲོ་བའི་ཉི་འོད།' }, { en: 'Still Lake', bo: 'གཡོ་མེད་མཚོ།' },
  { en: 'Snow Melody', bo: 'གངས་ཀྱི་དབྱངས།' }, { en: 'Soft Rain', bo: 'འཇམ་པའི་ཆར།' },
  { en: 'Morning Star', bo: 'ཐོ་རངས་སྐར་མ།' }, { en: 'Calm River', bo: 'ཞི་བའི་ཆུ་བོ།' },
  { en: 'Lotus Petal', bo: 'པདྨའི་འདབ་མ།' }, { en: 'Pine Shade', bo: 'ཐང་ཤིང་གི་གྲིབ།' },
  { en: 'Moonlit Path', bo: 'ཟླ་འོད་ལམ།' }, { en: 'Small Lamp', bo: 'མཆོད་མེ་ཆུང་ཆུང་།' },
  { en: 'Mountain Echo', bo: 'རི་ཡི་བྲག་ཅ།' }, { en: 'Clear Sky', bo: 'དྭངས་བའི་ནམ་མཁའ།' },
  { en: 'Drifting Leaf', bo: 'ལྡིང་བའི་ལོ་མ།' }, { en: 'Silent Bell', bo: 'ཅ་མེད་དྲིལ་བུ།' },
  { en: 'Golden Dawn', bo: 'གསེར་གྱི་ཐོ་རངས།' }, { en: 'Gentle Stream', bo: 'འཇམ་པའི་ཆུ་ཕྲན།' },
  { en: 'White Conch', bo: 'དུང་དཀར།' }, { en: 'Blue Poppy', bo: 'ཨུཏྤལ་སྔོན་པོ།' },
  { en: 'Evening Lamp', bo: 'དགོང་མོའི་མཆོད་མེ།' }, { en: 'Kind Heart', bo: 'སེམས་བཟང་།' },
  { en: 'Light Snow', bo: 'ཁ་བ་ཡང་པོ།' }, { en: 'Steady Breath', bo: 'དབུགས་བརྟན།' },
];
const RESIDENT_LOOKS = [{ name: 1, color: '#bdc5ad' }, { name: 9, color: '#cbbdab' }, { name: 7, color: '#b9c8c2' }, { name: 0, color: '#c8bd9c' }];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const params = new URLSearchParams(location.search);
(performance as any).__t0 = performance.now();
// the earlier Bodh Gaya (sites/bodhgaya/which.ts) has other distances, so its visitors get a room
// of their own: nobody in the usual temple would see them standing inside a wall
const HOME = roomId('bodhgaya', wantsEarlier() ? 20 : 1);
let room = params.get('room') ?? HOME;
if (!parseRoom(room)) room = HOME;
const temple = TEMPLES[parseRoom(room)!.temple];
const roomLabel = (id: string) => {
  const r = parseRoom(id)!;
  return `${pick(TEMPLES[r.temple].name)}, ${t('room')} ${r.n}`;
};

// ---- renderer and world -------------------------------------------------
// No multisampling on the canvas: the scene is drawn into the composer's own targets and
// only a full-screen quad ever reaches the canvas, so MSAA there smoothed nothing and cost
// a four-sample resolve of every pixel, every frame.
// before any shader compiles: lamps shade only the pixels they reach (kit/lights.ts); ?lamps=all in dev to compare
if (!(import.meta.env.DEV && params.get('lamps') === 'all')) lampsOnlyWhereTheyReach();
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
// production skips shader error checks: every program compile is faster
renderer.debug.checkShaderErrors = import.meta.env.DEV;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
$('world').append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);

applyDom();
$('temple-name').textContent = pick(temple.name);
$('temple-place').textContent = pick(temple.place);
$('loading-name').textContent = pick(temple.name);
// only this temple's site code (and the photo textures it declares) is fetched
const sitePending = temple.loadSite();
await Promise.race([
  Promise.all([document.fonts.load('600 48px "Noto Serif Tibetan"'), document.fonts.load('16px "Noto Sans Tibetan"')]),
  new Promise((r) => setTimeout(r, 2500)),
]);

// A phone builds a smaller area round the temple's heart or, at Bodh Gaya, all of it from
// lighter parts; a desktop gets everything (kit/area.ts). The statues are the same on both.
const small = wantsSmallArea();
const world = buildWorld(renderer, temple, await sitePending, small);
const RESIDENTS = temple.residents.map((r, i) => ({ ...r, ...RESIDENT_LOOKS[i % RESIDENT_LOOKS.length] }));
const BURNER = world.site.burner.position;
const BURNER_STAND = world.site.burner.stand;
const offerings = new Offerings(world.scene, world.groundHeight, world.site.shrines ?? []);
const scene = world.scene;
// the notice board of what is on, beside the way in (src/noticeboard.ts; its sheet is below)
const board = new NoticeBoard(world.site.board!, world.groundHeight);
scene.add(board.group);
world.boards.push(board.group);
world.colliders.push(board.collider);
// draws Gaussian-splat objects (such as the Bodh Gaya image) within the normal scene render
withSpark(({ SparkRenderer }) => scene.add(new SparkRenderer({ renderer })));
// a monk unless this visitor chose otherwise last time (the dress panel)
const me = new Avatar({ ...DEFAULT_LOOK, ...savedChoice() });
me.root.position.copy(world.site.spawn).add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, Math.random()));
scene.add(me.root);

const audio = new AudioEngine();
audio.isDay = () => isDay(temple);
audio.loadManifest(temple.id);
// the local audio studio pushes manifest changes straight into an open temple
import.meta.hot?.on('audio-manifest', (d: { temple: string }) => { if (d.temple === temple.id) audio.reload(temple.id); });

// ---- practice state ------------------------------------------------------
type Mode = 'free' | 'palms' | 'bow' | 'kneel' | 'beads' | 'instrument';
let mode: Mode = 'free';
let seat: number | null = null;
let palmsTimer = 0;
let bowCycle = -1;
let bowTime = 0;
// each tradition bows its own way; the temple's first style is the default
let bowStyle = temple.bowStyles[0];
me.setBowStyle(bowStyle);
const bowSelect = $<HTMLSelectElement>('bow-select');
$('bow-row').hidden = temple.bowStyles.length < 2;
bowSelect.addEventListener('change', () => {
  bowStyle = bowSelect.value as BowStyle;
  me.setBowStyle(bowStyle);
  if (mode === 'bow') net?.act('bow', bowStyle);
});
function renderBowStyles() {
  bowSelect.replaceChildren(...temple.bowStyles.map((s) => new Option(t(s), s, false, s === bowStyle)));
}

// circumambulation state (the walking itself is below, by the dock)
const kora = world.site.kora;
let koraOn = false;
/** true while the walk is issuing its own steps, so they don't count as the visitor moving */
let koraStepping = false;
let koraNext = 0;
let koraArrivals = 0;
/** steps taken before reaching the path itself: in through the gate, onto the path */
let koraLead: THREE.Vector3[] = [];

const player = new Player(me, camera, world, renderer.domElement, {
  onCushion: (c) => requestSeat(c),
  onBurner: () => offerIncense(),
  onBoard: () => readBoard(),
  // a walk the visitor starts (click or keys) ends circumambulation; its own steps don't
  onMoveStart: () => { if (!koraStepping) leavePractice(); },
});
player.yaw = world.site.spawnYaw;
player.camYaw = player.yaw + Math.PI;
if (world.site.spawnPitch !== undefined) player.camPitch = world.site.spawnPitch;
player.snapCamera();
player.onEyes = (on) => {
  $('btn-eyes').setAttribute('aria-pressed', String(on));
  // entered by zooming in, with a mouse: the browser wants a click before it lends the mouse
  if (on && matchMedia('(pointer: fine)').matches) setTimeout(() => { if (player.eyes && !player.mouseLook) toast(t('eyesClick')); }, 150);
};
// first person with a mouse: a dot marks what a click acts on; Esc gives the mouse back
player.onMouseLook = (locked) => {
  $('crosshair').hidden = !locked;
  if (locked) toast(t('eyesMouse'));
};
$('btn-eyes').addEventListener('click', () => player.setEyes(!player.eyes));

// ---- the dress panel -----------------------------------------------------
// While it is open the camera comes round to the front, like a game's character screen, and
// the view shifts so the avatar stands in the space beside the panel (or above it on a phone).
const wardrobePanel = $('wardrobe');
let camBeforeDressing: { yaw: number; pitch: number; dist: number; eyes: boolean } | null = null;
/** on a phone the panel is a sheet across the bottom rather than a column at the side */
const dressingSheet = () => wardrobePanel.offsetWidth > innerWidth * 0.8;
function frameForDressing() {
  if (wardrobePanel.hidden) return camera.clearViewOffset();
  const w = innerWidth, h = innerHeight;
  // over a sheet, the head sits a third of the way down the space above it, so the feet clear it too
  if (dressingSheet()) camera.setViewOffset(w, h, 0, h / 2 - wardrobePanel.offsetTop * 0.33, w, h);
  else camera.setViewOffset(w, h, -(wardrobePanel.offsetLeft + wardrobePanel.offsetWidth) / 2, 0, w, h);
}
const TRADITION_ROBES: Record<string, DressId> = { theravada: 'theravada', mahayana: 'zen' };
const dressing = wardrobe({
  panel: wardrobePanel,
  button: $('btn-dress'),
  initial: { who: me.look.who!, dress: me.look.dress! },
  monkDress: TRADITION_ROBES[temple.tradition] ?? 'tibetan',
  onChange: (c) => {
    me.setLook({ ...me.look, ...c });
    net?.look(c.who, c.dress);
  },
  onToggle: (open) => {
    if (open) {
      camBeforeDressing = { yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist, eyes: player.eyes };
      player.setEyes(false);
      player.camYaw = player.yaw; // in front of the avatar, looking at it
      player.camPitch = 0.12;
      player.camDist = dressingSheet() ? 3.2 : 2.5;
    } else if (camBeforeDressing) {
      Object.assign(player, { camYaw: camBeforeDressing.yaw, camPitch: camBeforeDressing.pitch, camDist: camBeforeDressing.dist });
      if (camBeforeDressing.eyes) player.setEyes(true);
      camBeforeDressing = null;
    }
    frameForDressing();
  },
});
if (import.meta.env.DEV) Object.assign(window, { __ritro: { player, me, world, camera, offerings, audio, renderer, board, readBoard: () => readBoard() } });

function leavePractice() {
  if (koraOn) stopKora();
  if (mode === 'bow') stopBow(false);
  if (mode === 'beads') closeOverlays();
  if (seat !== null) {
    seat = null;
    net?.stand();
  }
  if (mode !== 'instrument') mode = 'free';
  updateDock();
}

function startPalms() {
  if (mode === 'bow') return stopBow(true);
  mode = 'palms';
  me.setPose('palms');
  net?.act('hello');
  bubble(selfTagId, '🙏');
  clearTimeout(palmsTimer);
  palmsTimer = window.setTimeout(() => {
    if (mode === 'palms') {
      mode = seat !== null ? 'kneel' : 'free';
      me.setPose(seat !== null ? 'kneel' : 'idle');
    }
    updateDock();
  }, PALMS_SECONDS * 1000);
  updateDock();
}

function startBow() {
  player.stop();
  mode = 'bow';
  bowTime = 0;
  bowCycle = -1;
  me.setPose('bow');
  net?.act('bow', bowStyle);
  updateDock();
}

function stopBow(withPalms: boolean) {
  if (mode !== 'bow') return;
  mode = 'free';
  net?.act('stand');
  if (withPalms) startPalms();
  else me.setPose('idle');
  updateDock();
}

function requestSeat(c: Cushion) {
  if (RESIDENTS.some((r) => r.seat === c.index) || [...remotes.values()].some((r) => r.v.seat === c.index)) {
    return toast(t('noCushion'));
  }
  leavePractice();
  // walk over first; the seat is claimed on arrival so the walk itself doesn't release it
  // approach from the side the seat faces away from
  const yaw = c.yaw ?? Math.PI;
  const front = c.position.clone().add(new THREE.Vector3(-Math.sin(yaw) * 0.55, 0, -Math.cos(yaw) * 0.55));
  player.walkTo(front, () => player.walkTo(c.position, () => {
    if (net?.status === 'online') {
      pendingSeat = c;
      net.seat(c.index);
    } else {
      sit(c);
    }
  }));
}
let pendingSeat: Cushion | null = null;

function sit(c: Cushion) {
  seat = c.index;
  player.yaw = c.yaw ?? Math.PI;
  // face the image: in the eyes view the gaze rises to its face, otherwise the camera
  // swings round behind the sitter
  player.camYaw = player.yaw + Math.PI;
  player.lookPitch = 0.08;
  player.focus = c.focus ?? null;
  if (c.focus) {
    const eye = c.position.clone().setY(0.55); // kneeling eye height
    const to = c.focus.clone().sub(eye);
    player.camYaw = Math.atan2(-to.x, -to.z);
    player.lookPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
  }
  mode = 'kneel';
  me.setPose('kneel');
  updateDock();
}

function offerIncense() {
  leavePractice();
  toast(t('incenseQueue'));
  player.walkTo(BURNER_STAND, () => {
    player.yaw = Math.atan2(BURNER.x - me.root.position.x, BURNER.z - me.root.position.z);
    startPalms();
    setTimeout(() => {
      world.addIncense();
      net?.act('incense');
      audio.bowl();
      toast(t('incenseLit'));
    }, 1200);
  });
}

// ---- offerings: flowers and incense at the nearest shrine ----------------
const dlgOffer = $<HTMLDialogElement>('dlg-offer');

function renderOffer() {
  $('offer-flowers').replaceChildren(...FLOWER_IDS.map((id) => {
    const b = document.createElement('button');
    const img = new Image();
    img.src = flowerCanvas(id, 96).toDataURL();
    img.alt = '';
    const text = document.createElement('span');
    text.innerHTML = '<strong></strong><small></small>';
    text.querySelector('strong')!.textContent = pick(FLOWERS[id].name);
    text.querySelector('small')!.textContent = pick(FLOWERS[id].meaning);
    b.append(img, text);
    b.addEventListener('click', () => { dlgOffer.close(); offerFlowers(id); });
    return b;
  }));
}

/** walk to the nearest shrine (if there is one in reach), face it, then do `then` */
function atShrine(then: (spot: ReturnType<Offerings['nearest']>) => void) {
  leavePractice();
  const spot = offerings.nearest(me.root.position);
  if (!spot) return then(null);
  toast(t('offerWalk'));
  player.walkTo(spot.stand, () => {
    player.yaw = spot.yaw;
    then(spot);
  });
}

function offerFlowers(id: FlowerId) {
  atShrine((spot) => {
    startPalms();
    // with no shrine near, the flowers fall just ahead of the visitor
    const ahead = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(1.3).add(me.root.position);
    const at = spot ? spot.shower.clone() : ahead;
    setTimeout(() => {
      offerings.shower(id, at);
      net?.act('flowers', undefined, { item: id, at: [at.x, at.y, at.z] });
      audio.play('singing-bowl', 0.35);
      toast(t('flowersFall'));
    }, 700);
  });
}

function offerShrineIncense() {
  const spot = offerings.nearest(me.root.position);
  // without a shrine holder in reach, incense goes to the site's burner as before
  if (!spot?.holder) return offerIncense();
  atShrine(() => {
    startPalms();
    setTimeout(() => {
      const at = spot.holder!;
      offerings.incense(at);
      net?.act('incense', undefined, { at: [at.x, at.y, at.z] });
      audio.bowl();
      toast(t('incenseLit'));
    }, 1200);
  });
}

$('offer-incense').addEventListener('click', () => { dlgOffer.close(); offerShrineIncense(); });

// ---- what is on: the notice board and its sheet (src/events-ui.ts) -------
/** news for the visitor that waits for the loading veil to lift */
let afterVeil: string | null = null;
let veilUp = true;
const eventsSheet = eventsUi({
  dialog: $<HTMLDialogElement>('dlg-events'),
  temple,
  board,
  // the temple goes quiet under an event's video, and comes back after
  onVideo: (playing) => audio.duck(playing),
  onLiveHere: (title) => {
    const news = t('evLiveHere', { title });
    if (veilUp) afterVeil = news;
    else toast(news);
  },
});

/** walk to the notice board, face it, and open its sheet */
function readBoard() {
  leavePractice();
  if (me.root.position.distanceTo(board.stand) > 2.5) toast(t('evWalk'));
  player.walkTo(board.stand, () => {
    player.yaw = board.readYaw;
    // the camera comes round behind the reader, so the board is in view when the sheet closes
    player.camYaw = player.yaw + Math.PI;
    // the sheet wants the mouse: give it back from the eyes view
    if (player.mouseLook) document.exitPointerLock();
    eventsSheet.open();
  });
}

// ---- overlays ------------------------------------------------------------
const practiceLayer = $('practice-layer');
const mala = new Mala($('mala-host'), () => {
  audio.bead();
  beadPulse();
}, () => closeOverlays());
const instruments = new InstrumentStage($('woodfish-host'), temple.instruments, (id) => {
  if (!audio.enabled) toast(t('soundFirst'));
  audio.play(id);
}, (intensity) => audio.bowlRub(intensity), () => closeOverlays());

let lastBeadSent = 0;
function beadPulse() {
  const now = performance.now();
  if (now - lastBeadSent > 1500) {
    lastBeadSent = now;
    net?.act('bead');
  }
}

function openBeads() {
  if (mode === 'bow') stopBow(false);
  closeOverlays();
  mode = 'beads';
  me.setPose('beads');
  practiceLayer.hidden = false;
  mala.show();
  updateDock();
}

function openInstruments() {
  if (mode === 'bow') stopBow(false);
  closeOverlays();
  mode = 'instrument';
  practiceLayer.hidden = false;
  instruments.show();
  updateDock();
}

function closeOverlays() {
  const was = mode;
  mala.hide();
  instruments.hide();
  practiceLayer.hidden = true;
  if (was === 'beads' || was === 'instrument') {
    mode = seat !== null ? 'kneel' : 'free';
    me.setPose(seat !== null ? 'kneel' : 'idle');
  }
  updateDock();
}

// ---- circumambulation: walking clockwise round the temple, the shrine on the right ----
function koraStep() {
  if (!koraOn || !kora) return;
  const path = kora.path;
  koraStepping = true;
  const lead = koraLead.shift();
  if (lead) {
    player.walkTo(lead, () => koraStep());
  } else {
    player.walkTo(path[koraNext], () => {
      koraArrivals++;
      // a round is one full pass of the corners
      if (koraArrivals % path.length === 0) toast(t('koraRound').replace('{n}', String(koraArrivals / path.length)));
      koraNext = (koraNext + 1) % path.length;
      koraStep();
    });
  }
  koraStepping = false;
}

function startKora() {
  if (!kora) return;
  leavePractice();
  const path = kora.path;
  // from outside, come in by the gate; then join the path at its nearest point and carry
  // on clockwise from there, never doubling back
  koraLead = kora.inside(me.root.position) ? [] : kora.entrance.map((e) => e.clone());
  const from = koraLead.at(-1) ?? me.root.position;
  let best = Infinity;
  const q = new THREE.Vector3(), on = new THREE.Vector3();
  path.forEach((a, i) => {
    const b = path[(i + 1) % path.length];
    const ab = b.clone().sub(a);
    const t = THREE.MathUtils.clamp(from.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
    q.copy(a).addScaledVector(ab, t);
    const d = q.distanceToSquared(from);
    if (d < best) { best = d; on.copy(q); koraNext = (i + 1) % path.length; }
  });
  koraLead.push(on);
  koraArrivals = 0;
  koraOn = true;
  toast(t('koraStart'));
  updateDock();
  koraStep();
}

function stopKora() {
  koraOn = false;
  player.stop();
  updateDock();
}

// ---- dock and keys -------------------------------------------------------
document.querySelectorAll<HTMLButtonElement>('[data-practice]').forEach((b) => {
  b.addEventListener('click', () => {
    const p = b.dataset.practice;
    if (p === 'palms') startPalms();
    if (p === 'bow') (mode === 'bow' ? stopBow(true) : startBow());
    if (p === 'instrument') (mode === 'instrument' ? closeOverlays() : openInstruments());
    if (p === 'beads') (mode === 'beads' ? closeOverlays() : openBeads());
    if (p === 'offer') { renderOffer(); dlgOffer.showModal(); }
    if (p === 'kora') (koraOn ? stopKora() : startKora());
  });
});

function updateDock() {
  const active: Record<string, boolean> = { palms: mode === 'palms', bow: mode === 'bow', instrument: mode === 'instrument', beads: mode === 'beads', kora: koraOn };
  let lens = -1;
  // circumambulation is offered where the site has a path round its shrine
  document.querySelector<HTMLElement>('[data-practice=kora]')!.hidden = !kora;
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-practice]')].filter((b) => !b.hidden);
  tabs.forEach((b, i) => {
    const on = !!active[b.dataset.practice!];
    if (on) lens = i;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  // the tab bar's lens slides under the practice in progress
  const dock = document.querySelector<HTMLElement>('.dock')!;
  dock.style.setProperty('--tabs', String(tabs.length));
  dock.classList.toggle('lit', lens >= 0);
  const koraLabel = document.querySelector<HTMLElement>('[data-practice=kora] span')!;
  koraLabel.dataset.i18n = koraOn ? 'stopKora' : 'kora';
  koraLabel.textContent = t(koraLabel.dataset.i18n as Key);
  if (lens >= 0) dock.style.setProperty('--ti', String(lens));
  const bowLabel = document.querySelector<HTMLElement>('.bow-label')!;
  bowLabel.dataset.i18n = mode === 'bow' ? 'stopBow' : 'bow';
  bowLabel.textContent = t(bowLabel.dataset.i18n as Key);
  const hint = $('hint');
  const coarse = matchMedia('(pointer: coarse)').matches;
  hint.dataset.i18n = mode === 'bow' ? 'hintBowing' : coarse ? 'hintTouch' : 'hintDesktop';
  hint.textContent = t(hint.dataset.i18n as Key);
}

// Hold T to prostrate, like a game's hold-to-act key: a bar fills under Prostrate and the
// practice starts (or, while bowing, stops) once it is full, so a stray tap never sets it off.
const HOLD_MS = 500;
const bowTab = document.querySelector<HTMLElement>('[data-practice=bow]')!;
bowTab.style.setProperty('--hold', `${HOLD_MS}ms`);
let holdTimer = 0;
function holdT() {
  clearTimeout(holdTimer);
  bowTab.classList.add('holding');
  holdTimer = window.setTimeout(() => {
    bowTab.classList.remove('holding');
    // the mala or an instrument opened while the key was down: they come first
    if (mode === 'instrument' || mode === 'beads') return;
    mode === 'bow' ? stopBow(true) : startBow();
  }, HOLD_MS);
}
function releaseT() {
  clearTimeout(holdTimer);
  bowTab.classList.remove('holding');
}

/** Space: like starting to walk, a jump stands up from a cushion and leaves any practice */
function jump() {
  if (player.airborne) return;
  leavePractice();
  if (!player.jump()) return;
  net?.act('jump');
}

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.closest?.('input,dialog[open]')) return;
  if (e.key === 'Escape') {
    if (dressing.open) return dressing.close();
    // Esc leaves the eyes view (with the mouse captured, the browser lets go of it and that does it)
    if (player.eyes) return player.setEyes(false);
    return closeOverlays();
  }
  if (mode === 'instrument' || mode === 'beads') {
    if (e.key === '2' && mode === 'beads') closeOverlays();
    if (e.key === '5' && mode === 'instrument') closeOverlays();
    return;
  }
  // Space jumps; on a button reached with Tab it still presses the button instead
  if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    if (!e.repeat) jump();
  }
  if (e.key.toLowerCase() === 't' && !e.repeat) holdT();
  if (e.key.toLowerCase() === 'm' && !e.repeat) openMap();
  if (e.key === '1' || e.key === 'e') mode === 'bow' ? stopBow(true) : startBow();
  if (e.key === '2') openBeads();
  if (e.key === '3') startPalms();
  if (e.key === '5') openInstruments();
});
window.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 't') releaseT(); });
window.addEventListener('blur', releaseT);
// Space jumps, so it mustn't press whichever HUD button the mouse clicked last as well:
// those let go of focus after a click. A button reached with Tab keeps it, and buttons in
// the sheets keep theirs for the dialog's own focus handling.
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest?.('button');
  if (b && e.detail > 0 && !b.closest('dialog')) b.blur();
});

// ---- toast ---------------------------------------------------------------
let toastTimer = 0;
function toast(msg: string) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 3200);
}

// ---- remote visitors -----------------------------------------------------
interface Remote { v: Visitor; avatar: Avatar; target: THREE.Vector3; yaw: number; bowing: boolean; palmsUntil: number; hop: Hop }
const remotes = new Map<string, Remote>();
const tags = new Map<string, HTMLElement>();
const selfTagId = '__me';

/** a signed-in visitor's own name, else the quiet name the room gave them */
const nameText = (nameIdx: number, display?: string | null) => display || pick(NAMES[nameIdx % NAMES.length]);
function labelTag(el: HTMLElement) {
  el.querySelector('span')!.textContent = nameText(Number(el.dataset.name), el.dataset.display);
}
function makeTag(id: string, nameIdx: number, color: string, isMe = false, display?: string) {
  const el = document.createElement('div');
  el.className = 'tag' + (isMe ? ' me' : '');
  el.style.setProperty('--dot', color);
  el.dataset.name = String(nameIdx);
  if (display) el.dataset.display = display;
  el.innerHTML = `<i>${isMe ? t('me').replace('།', '') : ''}</i><span></span>`;
  labelTag(el);
  $('tags').append(el);
  tags.set(id, el);
  return el;
}
/** the name over a tag: a signed-in name, or (null) the quiet one again */
function nameTag(id: string, display: string | null) {
  const el = tags.get(id);
  if (!el) return;
  if (display) el.dataset.display = display;
  else delete el.dataset.display;
  labelTag(el);
}
function bubble(id: string, emoji: string) {
  const el = tags.get(id);
  if (!el) return;
  const b = document.createElement('span');
  b.className = 'bubble';
  b.textContent = emoji;
  el.append(b);
  setTimeout(() => b.remove(), 2000);
}

let myName = Math.floor(Math.random() * NAMES.length);
let myColor = '#bdc5ad';
makeTag(selfTagId, myName, myColor, true, session.person?.name);

// residents keep their seats in every room, in their own tradition's robes or lay dress
const residentAvatars = RESIDENTS.map((r, i) => {
  const a = new Avatar({ ...DEFAULT_LOOK, ...(r.who ? { who: r.who } : {}), ...(r.dress ? { dress: r.dress } : {}), ...(r.robe ? { robe: r.robe } : {}), ...(r.shirt ? { shirt: r.shirt } : {}) });
  const c = world.cushions[r.seat];
  a.root.position.copy(c.position);
  a.root.rotation.y = c.yaw ?? Math.PI;
  a.setBowStyle(temple.bowStyles[0]);
  a.setPose(r.pose ?? 'kneel');
  scene.add(a.root);
  makeTag(`resident:${i}`, r.name, r.color);
  return a;
});

/** a visitor's look as sent, checked: anything unknown is the monk */
const lookOf = (v: { who?: unknown; dress?: unknown }) => ({
  ...DEFAULT_LOOK,
  who: isWho(v.who) ? v.who : DEFAULT_LOOK.who,
  dress: isDress(v.dress) ? v.dress : DEFAULT_LOOK.dress,
});

function addRemote(v: Visitor) {
  if (v.id === net?.selfId || remotes.has(v.id)) return;
  const avatar = new Avatar(lookOf(v));
  avatar.root.position.set(v.x, world.groundHeight(v.x, v.z), v.z);
  avatar.root.rotation.y = v.yaw;
  scene.add(avatar.root);
  remotes.set(v.id, { v, avatar, target: new THREE.Vector3(v.x, 0, v.z), yaw: v.yaw, bowing: false, palmsUntil: 0, hop: new Hop() });
  makeTag(v.id, v.name, v.color, false, v.display);
}
function removeRemote(id: string) {
  const r = remotes.get(id);
  if (!r) return;
  scene.remove(r.avatar.root);
  r.avatar.dispose();
  remotes.delete(id);
  tags.get(id)?.remove();
  tags.delete(id);
}

// ---- networking ----------------------------------------------------------
let net: Net | null = null;

function connect() {
  net?.close();
  for (const id of [...remotes.keys()]) removeRemote(id);
  net = new Net(room, { onMessage, onStatus }, dressing.choice);
  net.connect();
  $('room-number').textContent = String(parseRoom(room)!.n);
  const url = new URL(location.href);
  url.searchParams.set('room', room);
  history.replaceState(null, '', url);
}

function onStatus(s: Net['status']) {
  if (s === 'offline') toast(t('offline'));
  if (s === 'full') toast(t('roomFull'));
  renderCount();
}

function onMessage(m: ServerMsg) {
  switch (m.type) {
    case 'snapshot': {
      for (const id of [...remotes.keys()]) removeRemote(id);
      const self = m.visitors.find((v) => v.id === m.selfId);
      if (self) {
        myName = self.name;
        myColor = self.color;
        const tag = tags.get(selfTagId)!;
        tag.style.setProperty('--dot', myColor);
        tag.dataset.name = String(myName);
        labelTag(tag);
      }
      m.visitors.forEach(addRemote);
      // a new connection knows nobody: tell it who is signed in here
      if (session.person) void sendAuth();
      $('people-cap').textContent = String(m.capacity);
      break;
    }
    case 'join': addRemote(m.visitor); break;
    case 'leave': removeRemote(m.id); break;
    case 'move': {
      const r = remotes.get(m.id);
      if (!r) break;
      Object.assign(r.v, { x: m.x, z: m.z, yaw: m.yaw, pose: m.pose });
      r.target.set(m.x, 0, m.z);
      r.yaw = m.yaw;
      if (m.pose === 'walk') r.bowing = false;
      break;
    }
    case 'act': {
      const r = remotes.get(m.id);
      if (!r) break;
      if (m.act === 'hello') { r.palmsUntil = performance.now() + PALMS_SECONDS * 1000; r.bowing = false; bubble(m.id, '🙏'); }
      if (m.act === 'bow') { r.bowing = true; if (m.style) r.avatar.setBowStyle(m.style); }
      if (m.act === 'stand') r.bowing = false;
      // positions carry no height: each client plays the jump itself
      if (m.act === 'jump') { r.bowing = false; r.palmsUntil = 0; r.hop.start(); }
      if (m.act === 'incense') (m.at ? offerings.incense(new THREE.Vector3(...m.at)) : world.addIncense());
      if (m.act === 'flowers' && m.item && m.at) offerings.shower(m.item, new THREE.Vector3(...m.at));
      if (m.act === 'bead') bubble(m.id, '📿');
      break;
    }
    case 'seat': {
      const r = remotes.get(m.id);
      if (r) r.v.seat = m.seat;
      break;
    }
    case 'name': {
      // this visitor's own tag follows their session here; everyone else's, the server
      const r = remotes.get(m.id);
      if (!r) break;
      r.v.display = m.display ?? undefined;
      nameTag(m.id, m.display);
      break;
    }
    case 'look': {
      const r = remotes.get(m.id);
      if (!r) break;
      const look = lookOf(m);
      Object.assign(r.v, { who: look.who, dress: look.dress });
      r.avatar.setLook(look);
      break;
    }
    case 'seat-granted':
      if (pendingSeat?.index === m.seat) sit(pendingSeat);
      pendingSeat = null;
      break;
    case 'seat-unavailable':
      pendingSeat = null;
      toast(t('noCushion'));
      break;
  }
  renderCount();
}

// ---- signed in: the name over this visitor ------------------------------
async function sendAuth() {
  const token = await session.token();
  // signed in but the token can't be renewed just now (offline): leave things as they are
  if (token) net?.auth(token);
}
let signedIn = !!session.person;
session.onChange((p) => {
  nameTag(selfTagId, p?.name || null);
  if (!!p === signedIn) return;
  signedIn = !!p;
  if (p) void sendAuth();
  else net?.auth(null);
});

function renderCount() {
  const n = net?.status === 'online' ? remotes.size + 1 : 1;
  $('people-count').textContent = String(n).padStart(2, '0');
}

function myNetPose(): NetPose {
  if (mode === 'kneel' || mode === 'bow') return 'kneel';
  if (mode === 'beads') return 'beads';
  const p = me.currentPose;
  return STEPPING.has(p) || p === 'crouch' ? (p as NetPose) : 'idle';
}

// ---- the map: where to do what -------------------------------------------
const dlgMap = $<HTMLDialogElement>('dlg-map');
dlgMap.querySelector<HTMLElement>('.if-kora')!.hidden = !kora;
const siteMapUi = siteMap({
  dialog: dlgMap, world, renderer,
  avatars: () => [me.root, ...[...remotes.values()].map((r) => r.avatar.root)],
  onAction(a) {
    if (a.kind === 'seat') requestSeat(a.seat);
    else if (a.kind === 'burner') offerIncense();
    else if (a.kind === 'kora') startKora();
    else if (a.kind === 'board') readBoard();
    else if (a.kind === 'offering') {
      // go and stand before the image, then choose what to offer there
      leavePractice();
      toast(t('offerWalk'));
      const s = a.spot;
      player.walkTo(s.stand, () => { player.yaw = s.yaw; renderOffer(); dlgOffer.showModal(); });
    } else {
      const p = a.to.clone();
      world.clampToBounds(p);
      p.y = world.groundHeight(p.x, p.z);
      player.walkTo(p);
    }
  },
});
const meDot = () => ({ x: me.root.position.x, z: me.root.position.z, yaw: player.yaw });
const othersDots = () => [...remotes.values()].map((r) => ({ x: r.avatar.root.position.x, z: r.avatar.root.position.z }));
function openMap() {
  // the map wants the mouse: give it back from the eyes view
  if (player.mouseLook) document.exitPointerLock();
  siteMapUi.show(meDot(), othersDots());
}
$('btn-map').addEventListener('click', openMap);
onLangChange(() => siteMapUi.relabel());
let mapRefreshAt = 0;

// ---- HUD -----------------------------------------------------------------
const soundBtn = $('btn-sound');
// sound is on by default; muting is remembered for the next visit
const MUTED_KEY = 'webuddhist.muted';
const rememberMuted = (muted: boolean) => { try { localStorage.setItem(MUTED_KEY, muted ? '1' : '0'); } catch { /* storage unavailable */ } };
/** the visitor has used the sound button: their choice beats sound-on-by-default */
let soundChosen = false;
soundBtn.addEventListener('click', async () => {
  soundChosen = true;
  try {
    if (audio.enabled) await audio.disable();
    else await audio.enable();
    rememberMuted(!audio.enabled);
  } catch {
    toast('Web Audio is not supported in this browser.');
  }
});
{
  // browsers only let sound start from a visitor's own touch, click or key, so it starts
  // on the first one anywhere (the sound button's own click decides for itself)
  let muted = false;
  try { muted = localStorage.getItem(MUTED_KEY) === '1'; } catch { /* storage unavailable */ }
  // not every event may start sound (a lone Shift doesn't; on phones the tap's end does),
  // so keep listening until it has really started
  const events = ['pointerdown', 'pointerup', 'keydown', 'touchend'];
  const stop = () => events.forEach((t) => window.removeEventListener(t, start, true));
  const start = (e: Event) => {
    if ((e.target as HTMLElement | null)?.closest?.('#btn-sound')) return;
    if (audio.enabled || soundChosen) return stop();
    audio.enable().then(() => { if (audio.enabled) stop(); }).catch(() => {});
  };
  if (!muted) events.forEach((t) => window.addEventListener(t, start, true));
}
function renderSound() {
  soundBtn.classList.toggle('on', audio.enabled);
  soundBtn.dataset.i18nLabel = audio.enabled ? 'soundOff' : 'soundOn';
  soundBtn.setAttribute('aria-label', t(soundBtn.dataset.i18nLabel as Key));
  soundBtn.title = t(soundBtn.dataset.i18nLabel as Key);
  document.querySelectorAll<HTMLInputElement>('[data-bus]').forEach((i) => { i.value = String(audio.levels[i.dataset.bus as Bus]); });
  const sw = $('bg-switch');
  sw.setAttribute('aria-checked', String(audio.background));
  sw.textContent = '';
  $('bg-desc').textContent = audio.background ? t('backgroundOn') : t('backgroundOff');
  // chant and music pickers come from the temple's audio manifest
  const chantSel = $<HTMLSelectElement>('chant-select');
  const chants = audio.manifest.chants;
  chantSel.replaceChildren(...(chants.length ? chants : [null]).map((c, i) => new Option(c ? pick(c.title) || c.src : t('synthChant'), String(i), false, i === audio.chantIndex)));
  chantSel.disabled = chants.length < 2;
  const musicSel = $<HTMLSelectElement>('music-select');
  $('music-row').hidden = !audio.manifest.music.length;
  musicSel.replaceChildren(new Option(t('none'), ''), ...audio.manifest.music.map((m, i) => new Option(pick(m.title) || m.src, String(i), false, i === audio.musicIndex)));
}
audio.onChange(renderSound);
$<HTMLSelectElement>('chant-select').addEventListener('change', (e) => {
  audio.chantIndex = Number((e.target as HTMLSelectElement).value);
  if (audio.chanting && !communal) audio.startChant(liveChantOffset());
});
$<HTMLSelectElement>('music-select').addEventListener('change', async (e) => {
  const v = (e.target as HTMLSelectElement).value;
  if (v === '') return audio.stopMusic();
  if (!audio.enabled) await audio.enable().catch(() => {});
  audio.startMusic(Number(v));
});

/** the chant runs like a live broadcast: join at wherever the day has reached */
const liveChantOffset = () => {
  const { h, m, s } = templeClock(temple);
  return h * 3600 + m * 60 + s;
};
let communal = false;
/**
 * With sound on, the chant plays: the communal service in its window, otherwise the
 * day's loop joined wherever it has reached, like tuning in to a live broadcast.
 */
function playChant() {
  const svc = activeService(temple, audio.serviceSeconds);
  communal = !!svc;
  audio.startChant(svc?.offset ?? liveChantOffset(), svc ? audio.serviceChantIndex(svc.kind) : audio.chantIndex);
}
let soundWasOn = false;
audio.onChange(() => {
  const turnedOn = audio.enabled && !soundWasOn;
  soundWasOn = audio.enabled;
  if (turnedOn && !audio.chanting) playChant();
});
setInterval(() => {
  // move between the live loop and the communal service as its window opens and closes
  const svc = activeService(temple, audio.serviceSeconds);
  if (audio.enabled && (!audio.chanting || !!svc !== communal)) playChant();
  $('orb').classList.toggle('night', !isDay(temple));
  $('orb').setAttribute('aria-label', isDay(temple) ? t('day') : t('night'));
}, 1000);

document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as 'en' | 'bo')));
function renderLang() {
  document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
  $('temple-name').textContent = pick(temple.name);
  $('temple-place').textContent = pick(temple.place);
  for (const [, el] of tags) {
    labelTag(el);
    if (el.classList.contains('me')) el.querySelector('i')!.textContent = t('me').replace('།', '');
  }
  mala.renderCount();
  instruments.render();
  renderBowStyles();
  if (dlgOffer.open) renderOffer();
  updateDock();
  renderSound();
}
onLangChange(renderLang);

document.querySelectorAll<HTMLInputElement>('[data-bus]').forEach((i) => {
  i.addEventListener('input', () => audio.setLevel(i.dataset.bus as Bus, Number(i.value)));
});
$('bg-switch').addEventListener('click', () => audio.setBackground(!audio.background));

const dlgRooms = $<HTMLDialogElement>('dlg-rooms');
const dlgPeople = $<HTMLDialogElement>('dlg-people');
const dlgSettings = $<HTMLDialogElement>('dlg-settings');
// (the dress panel's Done is not in a dialog: it closes itself)
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog')?.close()));
for (const d of [dlgRooms, dlgPeople, dlgSettings]) {
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}
$('btn-settings').addEventListener('click', () => { renderSound(); dlgSettings.showModal(); });
// signing in, which is optional, sits at the top of Settings (src/account.ts)
accountUi({ settings: dlgSettings, toast });
$('btn-people').addEventListener('click', () => {
  const list = $('people-list');
  list.innerHTML = '';
  type Entry = [number, string, boolean, string | undefined];
  const entries: Entry[] = [
    [myName, myColor, true, session.person?.name],
    ...[...remotes.values()].map((r): Entry => [r.v.name, r.v.color, false, r.v.display]),
    ...RESIDENTS.map((r): Entry => [r.name, r.color, false, undefined]),
  ];
  for (const [name, color, isMe, display] of entries) {
    const li = document.createElement('li');
    li.innerHTML = '<i></i><span></span>';
    li.querySelector('i')!.style.setProperty('--dot', color);
    li.querySelector('span')!.textContent = nameText(name, display) + (isMe ? ` (${t('me')})` : '');
    list.append(li);
  }
  dlgPeople.showModal();
});

$('btn-room').addEventListener('click', () => { renderRooms(null); dlgRooms.showModal(); refreshRooms(); });
$('room-refresh').addEventListener('click', refreshRooms);
async function refreshRooms() { renderRooms(await fetchRoomCounts()); }
function renderRooms(counts: Record<string, number> | null) {
  $('room-current').textContent = `${t('current')}: ${roomLabel(room)}`;
  const grid = $('room-grid');
  grid.innerHTML = '';
  // the current temple first, then the others
  const order = [temple.id, ...TEMPLE_IDS.filter((id) => id !== temple.id)];
  for (const tid of order) {
    const def = TEMPLES[tid];
    const ids = Array.from({ length: INSTANCES_PER_TEMPLE }, (_, i) => roomId(tid, i + 1));
    const total = counts ? ids.reduce((sum, id) => sum + (counts[id] ?? 0), 0) : undefined;
    const section = document.createElement('section');
    section.className = 'temple-group';
    section.innerHTML = '<header><strong></strong><small></small></header><div class="room-grid-inner"></div>';
    section.querySelector('strong')!.textContent = pick(def.name);
    section.querySelector('small')!.textContent = pick(def.place);
    if (total !== undefined) section.querySelector('header')!.dataset.total = String(total);
    const inner = section.querySelector('.room-grid-inner')!;
    for (const id of ids) {
      const count = counts?.[id];
      const full = count !== undefined && count >= ROOM_CAPACITY;
      const b = document.createElement('button');
      b.setAttribute('aria-current', String(id === room));
      b.disabled = full && id !== room;
      b.innerHTML = '<strong></strong><small></small>';
      b.querySelector('strong')!.textContent = String(parseRoom(id)!.n);
      b.querySelector('small')!.textContent = count === undefined ? '…' : `${count}/${ROOM_CAPACITY}`;
      b.addEventListener('click', () => {
        dlgRooms.close();
        if (id === room) return;
        if (parseRoom(id)!.temple !== temple.id) {
          // a different temple needs its own world, so load it fresh
          const url = new URL(location.href);
          url.searchParams.set('room', id);
          location.assign(url);
          return;
        }
        room = id;
        leavePractice();
        connect();
      });
      inner.append(b);
    }
    grid.append(section);
  }
}

$('btn-exit').addEventListener('click', () => {
  // leaving is offered in Settings; the sheet sits above everything, so close it first
  (document.getElementById('dlg-settings') as HTMLDialogElement).close();
  net?.close();
  net = null;
  audio.disable();
  $('exit-name').textContent = pick(temple.name);
  $('exit-screen').hidden = false;
});
$('btn-stay').addEventListener('click', () => location.reload());

// resting: a hidden tab gives up its place after a while
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = performance.now();
  else if (net && performance.now() - hiddenAt > 120_000 && !audio.background) {
    net.close();
    net = null;
    $('rest').hidden = false;
  }
});
$('btn-resume').addEventListener('click', () => {
  $('rest').hidden = true;
  connect();
});

// ---- frame loop ----------------------------------------------------------
// a soft glow on lamps, flames and floodlit gold: gentle by day, stronger at night
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.1, 0.45, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  frameForDressing();
}
addEventListener('resize', resize);
resize();

const tmp = new THREE.Vector3();
const clock = new THREE.Clock();
let first = true;

// Adaptive quality (see QualityGovernor): the render resolution steps down while frames run
// long and back up with headroom; large canvases start one step down, and bloom goes at
// the lowest step.
const quality = new QualityGovernor(pixelRatioSteps(devicePixelRatio), 0);
quality.step = startStep(quality.steps, innerWidth, innerHeight);
function applyQuality() {
  renderer.setPixelRatio(quality.pixelRatio);
  composer.setPixelRatio(quality.pixelRatio);
  bloom.enabled = quality.bloom;
  resize();
}
if (quality.step > 0) applyQuality();
function adaptQuality(raw: number) {
  if (quality.sample(raw)) applyQuality();
}

// line-of-sight checks for name tags are spread out: each tag is re-checked a few times a second
const occlusionRay = new THREE.Raycaster();
occlusionRay.layers.enable(MERGED_LAYER); // buildings merged for drawing still answer from their originals
const hiddenBehind = new Map<string, { at: number; hidden: boolean }>();
function occluded(id: string, head: THREE.Vector3, dist: number) {
  const occ = world.site.occluders;
  if (!occ?.length) return false;
  const now = performance.now();
  const prev = hiddenBehind.get(id);
  if (prev && now - prev.at < 250) return prev.hidden;
  occlusionRay.set(camera.position, head.clone().sub(camera.position).normalize());
  occlusionRay.far = dist - 0.3;
  const hidden = occlusionRay.intersectObjects(occ, true).length > 0;
  hiddenBehind.set(id, { at: now + Math.random() * 60, hidden });
  return hidden;
}

function placeTag(id: string, avatar: Avatar) {
  const el = tags.get(id);
  if (!el) return;
  // no tag floating in front of your own eyes
  if (id === selfTagId && player.eyes) { el.style.display = 'none'; return; }
  avatar.headTop(tmp);
  const dist = tmp.distanceTo(camera.position);
  const blocked = dist < 28 && occluded(id, tmp.clone(), dist);
  tmp.project(camera);
  const visible = !blocked && tmp.z < 1 && dist < 28 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
  el.style.display = visible ? '' : 'none';
  if (!visible) return;
  const x = (tmp.x * 0.5 + 0.5) * innerWidth;
  const y = (-tmp.y * 0.5 + 0.5) * innerHeight;
  const s = THREE.MathUtils.clamp(5 / dist, 0.7, 1.1);
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${s})`;
}

// the sun's shadow map is redrawn only as often as what is in it changes (see shadowDue)
let sunShadow: THREE.LightShadow | null = null;
let shadowAt = 0;
function refreshSunShadow(now: number, lively: boolean) {
  if (!sunShadow || !shadowDue(now, shadowAt, lively)) return;
  shadowAt = now;
  sunShadow.needsUpdate = true;
}

// what the camera sees this frame: avatars outside it, or seated far away, animate less often
const view = { frustum: new THREE.Frustum(), eye: camera.position };
// levels of detail: far buildings drawn from coarser copies, far canopies with fewer leaves
// (kit/lod.ts). A frame that redraws the kept indoor shadows draws everything in full.
const lod = new Lod();
let lodFinest = true;
const viewMatrix = new THREE.Matrix4();

function frame() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.1);
  adaptQuality(rawDt);
  const walking = player.update(dt);
  // the walk gave up on a point it couldn't reach (something in the way): go on to the next
  if (koraOn && kora && !player.target) {
    if (!koraLead.length) koraNext = (koraNext + 1) % kora.path.length;
    koraStep();
  }
  if (player.airborne) {
    me.setPose('jump');
  } else if (walking) {
    if (mode === 'palms' || mode === 'kneel') mode = 'free';
    me.setPose(player.gait === 'run' ? 'run' : player.gait === 'crouch' ? 'crouchWalk' : 'walk');
  } else if (mode === 'free' && player.gait === 'crouch') {
    // crouching only from standing: C does nothing while seated, bowing or greeting
    me.setPose('crouch');
  } else if (STEPPING.has(me.currentPose) || me.currentPose === 'crouch' || me.currentPose === 'jump') {
    me.setPose('idle');
  }
  if (mode === 'bow') {
    bowTime += dt;
    const cycle = Math.floor(bowTime / BOW_SECONDS[bowStyle]);
    if (cycle !== bowCycle) { bowCycle = cycle; audio.bowl(); }
  }
  me.update(dt);
  net?.move(me.root.position.x, me.root.position.z, player.yaw, myNetPose());
  camera.updateMatrixWorld();
  view.frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let lively = me.moving;

  const now = performance.now();
  for (const r of remotes.values()) {
    const p = r.avatar.root.position;
    const gap = Math.hypot(r.target.x - p.x, r.target.z - p.z);
    p.x += (r.target.x - p.x) * Math.min(1, dt * 8);
    p.z += (r.target.z - p.z) * Math.min(1, dt * 8);
    p.y = world.groundHeight(p.x, p.z) + r.hop.update(Math.min(dt, 0.05));
    const dy = Math.atan2(Math.sin(r.yaw - r.avatar.root.rotation.y), Math.cos(r.yaw - r.avatar.root.rotation.y));
    r.avatar.root.rotation.y += dy * Math.min(1, dt * 10);
    let pose: Pose = 'idle';
    const crouched = r.v.pose === 'crouch' || r.v.pose === 'crouchWalk';
    if (r.hop.airborne) pose = 'jump';
    else if (r.bowing) pose = 'bow';
    else if (now < r.palmsUntil) pose = 'palms';
    else if (gap > 0.05 || STEPPING.has(r.v.pose as Pose) && gap > 0.02) pose = r.v.pose === 'run' ? 'run' : crouched ? 'crouchWalk' : 'walk';
    else if (r.v.pose === 'kneel') pose = 'kneel';
    else if (r.v.pose === 'beads') pose = 'beads';
    else if (crouched) pose = 'crouch';
    r.avatar.setPose(pose);
    if (r.avatar.update(dt, view) && r.avatar.moving) lively = true;
    placeTag(r.v.id, r.avatar);
  }
  residentAvatars.forEach((a, i) => {
    if (a.update(dt, view) && a.moving) lively = true;
    placeTag(`resident:${i}`, a);
  });
  refreshSunShadow(now, lively);
  // the map's dots follow everyone a few times a second while it is open
  if (siteMapUi.open && now > mapRefreshAt) {
    mapRefreshAt = now + 200;
    siteMapUi.refresh(meDot(), othersDots());
  }
  placeTag(selfTagId, me);

  $('btn-incense').hidden = mode === 'bow' || me.root.position.distanceTo(BURNER) > 3.6;
  world.update(dt, new Date());
  offerings.update(dt);
  board.update(now / 1000, 1 - world.daylight);
  bloom.strength = 0.06 + (1 - world.daylight) * 0.32;
  lod.update(camera, renderer.domElement.height, lodFinest);
  lodFinest = false;
  composer.render();
  if (first) {
    first = false;
    console.info(`load: first frame rendered at ${(performance.now() - (performance as any).__t0).toFixed(0)}ms`);
    $('loading').classList.add('fade');
    setTimeout(() => $('loading').remove(), 900);
    veilUp = false;
    if (afterVeil) setTimeout(() => toast(afterVeil!), 1800);
  }
  requestAnimationFrame(frame);
}

$('btn-incense').addEventListener('click', offerIncense);
// the controls hint fades once the visitor has had time to read it
setTimeout(() => { $('hint').style.opacity = '0'; }, 9000);
renderLang();
connect();

// Settle the scene behind the loading veil: wait for the photo textures and statue
// models the site requested, pre-upload every texture to the GPU and compile all
// shaders, so walking around afterwards does not hitch on mid-play loads.
const tSettle = performance.now();
const { patience = 9000, progress } = world.site;
const bar = $('loading-bar');
bar.hidden = !progress;
const barTimer = progress && setInterval(() => { bar.style.setProperty('--in', String(progress())); }, 200);
await Promise.race([
  Promise.allSettled([...photosPending(), ...statuesPending(), world.site.settled]),
  new Promise((r) => setTimeout(r, patience)),
]);
clearInterval(barTimer);
if (progress) bar.style.setProperty('--in', '1');
const tAssets = performance.now();
// on a phone, what loaded late (such as Bodh Gaya's architecture) is trimmed to the small area too
const trimmed = world.trim();
if (world.area) console.info(`load: small area (${world.area.x1 - world.area.x0} x ${world.area.z1 - world.area.z0} m); trimmed ${trimmed.objects} more objects`);
// bake the meshes that never move into a few merged ones: thousands of draw calls become
// hundreds. The site's animations are stepped through day and night to see what moves.
// (dev: ?merge=0 leaves everything unmerged, to compare)
const merge = import.meta.env.DEV && params.get('merge') === '0' ? { candidates: 0, animated: 0, replaced: 0, merged: 0 } : mergeStatic(world.siteRoots, scene, {
  animate() {
    for (const night of [0, 1, 0.5]) {
      for (let i = 1; i <= 4; i++) world.site.update(0.25, night, 40 + night * 9 + i * 0.25);
    }
  },
  skip: (o) => world.site.keepUnmerged?.(o) ?? false,
});
const tMerge = performance.now();
// coarser copies of the larger meshes, built in a worker while the GPU warms up below; each
// is drawn from the moment it arrives (dev: ?lod=0 keeps everything in full, to compare)
if (!(import.meta.env.DEV && params.get('lod') === '0')) {
  lod.build([...world.siteRoots, ...scene.children.filter((o) => o.userData.merged)], (o) => world.site.keepUnmerged?.(o) ?? false)
    .then((s) => console.info(`load: levels of detail for ${s.meshes} meshes in ${(performance.now() - tMerge).toFixed(0)}ms: ${(s.before / 1e3).toFixed(0)}k triangles, ${(s.finest / 1e3).toFixed(0)}k welded, ${(s.coarsest / 1e3).toFixed(0)}k at the furthest`));
}
for (const t of loadedPhotos()) renderer.initTexture(t);
// the scene is drawn into the composer's target, never straight to the screen: compiled for the
// screen, every program would be compiled a second time by the first frame
renderer.setRenderTarget(composer.renderTarget1);
const compiled = renderer.compileAsync(scene, camera);
renderer.setRenderTarget(null);
await compiled;
// warm-up frame behind the veil: compiles the programs compileAsync does not cover
// (shadow-map depth variants, bloom and output passes, splat renderer) and renders
// the shadow map, so the visitor never feels those compiles as a freeze mid-play
world.update(0, new Date());
composer.render();
// Indoor spot and point lights never move, so their shadow maps are drawn once, not every
// frame (each one re-renders every shadow caster). Only the sun's shadow stays live, for
// the walking visitors. A statue that lands after the veil lifts refreshes them once more.
const fixedShadows: THREE.LightShadow[] = [];
scene.traverse((o) => {
  if ((o as THREE.Light).isLight && o.castShadow && !(o as THREE.DirectionalLight).isDirectionalLight) {
    fixedShadows.push((o as THREE.Light).shadow!);
  }
});
for (const s of fixedShadows) { s.autoUpdate = false; s.needsUpdate = true; }
scene.traverse((o) => {
  if ((o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) sunShadow = (o as THREE.DirectionalLight).shadow;
});
if (sunShadow) (sunShadow as THREE.LightShadow).autoUpdate = false;
// statue models and splats swap in during the first seconds: redraw those shadows a few times
const refreshShadows = () => { fixedShadows.forEach((s) => { s.needsUpdate = true; }); lodFinest = true; };
Promise.allSettled(statuesPending()).then(refreshShadows);
for (const sec of [3, 8, 15, 30]) setTimeout(refreshShadows, sec * 1000);
if (import.meta.env.DEV) Object.assign(window, { __perf: { renderer, scene, camera, composer, merge, world, lod, player, THREE } });
console.info(`load: world ${(tSettle - (performance as any).__t0).toFixed(0)}ms, assets ${(tAssets - tSettle).toFixed(0)}ms, merge ${(tMerge - tAssets).toFixed(0)}ms (${merge.replaced} meshes into ${merge.merged}), gpu ${(performance.now() - tMerge).toFixed(0)}ms`);
frame();
