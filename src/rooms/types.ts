import type * as THREE from 'three';
import type { DressId, Who } from '../../shared/looks';
import type { TempleId } from '../../shared/rooms';

export type Bilingual = { en: string; bo: string };
export type Tradition = 'pan' | 'vajrayana' | 'theravada' | 'mahayana';

/** a sound-making object a visitor can play from the instrument tray */
export type InstrumentId =
  | 'woodfish' | 'singing-bowl' | 'bell-dorje' | 'damaru' | 'nga-drum'
  | 'rolmo' | 'gong' | 'temple-bell' | 'dharma-drum';

/** how this tradition bows; the avatar has an animation for each */
export type BowStyle = 'tibetan-prostration' | 'five-point' | 'east-asian-bow' | 'standing-bow';

export interface StatueDef {
  id: string;
  name: Bilingual;
  role: Bilingual;
  /** x offset on the altar (hall-local, metres) */
  x: number;
  scale: number;
  /** robe/body tint; statues are gilded by default */
  tint: number;
  halo: number;
}

export interface Box2 { x0: number; x1: number; z0: number; z1: number }
/** a seat; `yaw` is the direction a seated visitor faces (avatar forward is +z) */
export interface Cushion {
  index: number; position: THREE.Vector3; mesh: THREE.Mesh; yaw?: number;
  /** what someone sitting here looks at, such as the main image's face */
  focus?: THREE.Vector3;
}

/** a place to make offerings: where to stand, where flowers fall, where incense goes */
export interface OfferingSpot {
  /** where the visitor stands to offer, and the world yaw they face */
  stand: THREE.Vector3;
  yaw: number;
  /** centre and radius of a flower shower, kept within `area` if given (e.g. not behind glass) */
  shower: THREE.Vector3;
  radius: number;
  area?: { x0: number; x1: number; z0: number; z1: number };
  /** raised surfaces flowers come to rest on (tables, thrones) */
  ledges?: { x0: number; x1: number; z0: number; z1: number; y: number }[];
  /** top of an incense holder's sand; the holder is built there */
  holder?: THREE.Vector3;
}

/** a named place shown on the map */
export interface Landmark { name: Bilingual; at: THREE.Vector3 }

/** a resident practitioner who stays on one seat */
export interface Resident {
  seat: number; robe?: number; shirt?: number; pose?: 'kneel' | 'bow' | 'beads';
  /** lay practitioners: who they are and what they wear (a monk in robes if left out) */
  who?: Who; dress?: DressId;
}

/** everything a temple's buildings contribute to the shared world */
export interface Site {
  /** meshes the visitor can click to walk on */
  floor: THREE.Object3D[];
  cushions: Cushion[];
  colliders: Box2[];
  burner: { object: THREE.Object3D; position: THREE.Vector3; stand: THREE.Vector3 };
  spawn: THREE.Vector3;
  /** world yaw the visitor faces on arrival (avatar forward is +z) */
  spawnYaw: number;
  /**
   * Orbit-camera pitch on arrival. The default (0.32) looks down at the avatar; lower is
   * more level, so more of a tall temple shows. The third-person view never looks up, so
   * this is at least just above level (player.ts); looking up is for the eyes view.
   */
  spawnPitch?: number;
  bounds: Box2;
  /**
   * The smaller area phones get (kit/area.ts): walking stops at its edge and scenery beyond
   * it is left out. It must hold every seat, offering spot, the burner and the
   * circumambulation path, which all visitors share wherever they are.
   */
  area?: Box2;
  groundHeight(x: number, z: number): number;
  /** solid buildings that hide name tags behind them */
  occluders?: THREE.Object3D[];
  /**
   * Masonry the orbit camera may not pass into: walls (full height) and roofs (from y0
   * up), or low ones it can look over (up to y1). Meeting one, the camera pulls in toward the
   * avatar instead.
   */
  cameraSolids?: (Box2 & { y0?: number; y1?: number })[];
  /** shrines where visitors offer flowers and incense */
  shrines?: OfferingSpot[];
  /** the named places the map labels (seats, shrines, the burner and the kora it marks itself) */
  landmarks?: Landmark[];
  /**
   * The notice board of what is on (src/noticeboard.ts): the middle of its foot, and the world
   * yaw its face looks toward, where visitors stand to read it. In the open, on the way in.
   */
  board?: { at: THREE.Vector3; yaw: number };
  /**
   * Circumambulation: the path round the main shrine, clockwise (the shrine on the right),
   * whether a point is within its enclosure, and the way in from outside it.
   */
  kora?: { path: THREE.Vector3[]; inside(p: THREE.Vector3): boolean; entrance: THREE.Vector3[] };
  /** night is 0 by day and 1 at night; drive lamps, flags, water… */
  update(dt: number, night: number, elapsed: number): void;
  /**
   * Resolves once parts that load after the build (and replace what stood in) are in.
   * Static meshes are merged after it, behind the loading veil (kit/merge.ts).
   */
  settled?: Promise<unknown>;
  /** how long the loading veil may wait for `settled`, in ms (9000 if not given) */
  patience?: number;
  /** how much of it is in, 0 to 1: shown as a line on the loading veil */
  progress?(): number;
  /** subtrees not to merge yet: stand-ins still waiting to be replaced when the merge runs */
  keepUnmerged?(o: THREE.Object3D): boolean;
}

export interface SiteContext {
  scene: THREE.Scene;
  temple: TempleDef;
  rng: () => number;
  /** for sites that prepare pictures on the graphics chip itself */
  renderer?: THREE.WebGLRenderer;
  /** a phone: the site may skip scenery outside its `area` while building (the rest is trimmed after) */
  small: boolean;
}

export interface TempleDef {
  id: TempleId;
  tradition: Tradition;
  name: Bilingual;
  /** where it is, shown in the room picker */
  place: Bilingual;
  /**
   * Where it really is: its map point, and names a place there goes by (any script). Events
   * the backend holds here go first on its notice board (src/events.ts).
   */
  where: { lat: number; lon: number; names: string[] };
  hall: {
    name: Bilingual;
    signboard: string;
    pillarColor: number;
    wallColor: number;
    roofColor: number;
  };
  statues: StatueDef[];
  instruments: InstrumentId[];
  bowStyles: BowStyle[];
  /** communal chanting times in the temple's local clock */
  services: { kind: 'dawn' | 'evening'; hour: number; minute: number }[];
  /** IANA zone for day/night and service times */
  timeZone: string;
  /** resident practitioners; their seats must match SEATING in shared/rooms.ts */
  residents: Resident[];
  /** sky colours and how far the haze starts and ends (metres) */
  sky?: { dayTop: number; dayBottom: number; fog: number; fogNear?: number; fogFar?: number };
  /** loads the temple's bespoke site code on demand, so a visit fetches only its own temple */
  loadSite(): Promise<(ctx: SiteContext) => Site>;
}
