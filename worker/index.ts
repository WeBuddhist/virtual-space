// Cloudflare Worker: serves the built site, routes /presence to one Durable Object
// per room, answers /rooms from a single Lobby object that rooms report to, and passes
// the sign-in calls at /api on to the WeBuddhist backend.
// Mirrors the observed sansatemple behaviour: 100 rooms, 100 visitors each,
// seat reservations, and practice events relayed to everyone in the room.
import { DurableObject } from 'cloudflare:workers';
import { displayName, isApiRoute, sharedSeconds } from '../shared/api';
import { isFlower } from '../shared/offerings';
import { isDress, isWho } from '../shared/looks';
import { ALL_ROOM_IDS, ROOM_CAPACITY as CAPACITY, SEATING, parseRoom } from '../shared/rooms';
import { Recent } from './recent';

interface Env {
  ASSETS: Fetcher;
  ROOM: DurableObjectNamespace<Room>;
  LOBBY: DurableObjectNamespace<Lobby>;
  /** optional Cloudflare Realtime TURN key (wrangler secret put …); without it voice uses STUN only */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  /** the WeBuddhist backend that /api is passed on to (wrangler.jsonc vars; .dev.vars to change it locally) */
  BACKEND_URL: string;
}

const NAME_COUNT = 24;
const COLORS = ['#bdc5ad', '#cbbdab', '#b9c8c2', '#c8bd9c', '#c9b3b8', '#b4bfd0', '#d1c3a3', '#b8c9b0'];
const POSES = new Set(['walk', 'run', 'crouch', 'crouchWalk', 'kneel', 'beads', 'idle']);
/** the poses a visitor moves in; moving gives up a seat */
const STEPPING = new Set(['walk', 'run', 'crouchWalk']);
const ACTS = new Set(['hello', 'bow', 'stand', 'bead', 'incense', 'flowers', 'jump']);
/** a point in the site, as [x, y, z] metres, or undefined if malformed */
const point = (p: unknown): [number, number, number] | undefined =>
  Array.isArray(p) && p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)
    ? (p.map((n) => Math.round(n * 100) / 100) as [number, number, number]) : undefined;
const BOW_STYLES = new Set(['tibetan-prostration', 'five-point', 'east-asian-bow', 'standing-bow']);
const ROOM_IDS = ALL_ROOM_IDS;
const ROOM_SET = new Set(ROOM_IDS);
const DEFAULT_ROOM = ROOM_IDS[0];

interface Visitor {
  id: string; name: number; color: string;
  x: number; z: number; yaw: number;
  pose: string; seat: number | null;
  /** who they are and what they wear, from the dress panel (absent on sockets that predate it: a monk) */
  who?: string; dress?: string;
  /** proximity voice: 0 off, 1 listening (sound on), 2 speaking (mic live) */
  voice?: 0 | 1 | 2;
  /** a signed-in visitor's name, as the WeBuddhist backend has it (never what the client says) */
  display?: string;
}
/** per-socket state, kept as a hibernation attachment */
interface Attachment {
  room: string; v: Visitor; lastMove: number; joined: number;
  /** the last sign-in check: when it was asked for, and which one (a later one wins) */
  authAt?: number; authSeq?: number;
}

// clients ping every 20s; the runtime answers without waking the room, and an
// alarm sweeps sockets that went silent (e.g. a handshake abandoned mid-reload)
const STALE_MS = 90_000;
const SWEEP_MS = 60_000;

/** a WebRTC offer, answer or ICE candidate relayed between two visitors */
const RTC_MAX = 12_000;
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** ICE servers for voice: short-lived Cloudflare TURN credentials when a key is set, else STUN */
async function iceServers(env: Env) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return STUN;
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }),
    });
    if (!res.ok) return STUN;
    const body = (await res.json()) as { iceServers?: unknown };
    return body.iceServers ? [...STUN, ...[body.iceServers].flat()] : STUN;
  } catch {
    return STUN;
  }
}

/** request headers the backend needs; nothing else (cookies included) leaves this Worker */
const API_HEADERS = ['authorization', 'content-type', 'accept', 'accept-language'];

/** public answers (the events on the notice boards), shared by visitors for a minute */
const recent = new Recent();

/**
 * /api, as webuddhist.com's own server does it: the request goes to the backend unchanged and
 * its answer comes back unchanged, so the client talks to the backend as if it were here. Only
 * the calls the temple makes (shared/api.ts) pass; anything else is not found.
 */
async function toBackend(req: Request, url: URL, env: Env): Promise<Response> {
  if (!isApiRoute(req.method, url.pathname)) return Response.json({ detail: 'Not Found' }, { status: 404 });
  const shared = sharedSeconds(req.method, url.pathname, req.headers.has('authorization'));
  const headers = new Headers();
  // an answer kept for everyone is asked for as nobody in particular
  for (const h of shared ? ['accept'] : API_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  // the visitor's address, for the backend's own logs and limits (or every request is Cloudflare's)
  const ip = req.headers.get('cf-connecting-ip');
  if (ip && !shared) headers.set('x-forwarded-for', ip);
  const ask = () => fetch(new URL(url.pathname + url.search, env.BACKEND_URL), {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
    redirect: 'manual',
  });
  try {
    if (shared) return await recent.through(url.pathname + url.search, shared, ask);
    const res = await ask();
    const out = new Response(res.body, res);
    // tokens and personal details: never cached anywhere on the way
    out.headers.set('cache-control', 'no-store');
    return out;
  } catch {
    return Response.json({ detail: 'Backend unavailable' }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}

/** at most one sign-in check per visitor in this long: each one asks the backend */
const AUTH_GAP_MS = 3000;
const TOKEN_MAX = 4096;

/**
 * Who a backend access token belongs to: their name, or null when the backend turns the token
 * down. Undefined when the backend couldn't be asked, so nothing changes.
 */
async function nameFor(token: string, env: Env): Promise<string | null | undefined> {
  try {
    const res = await fetch(new URL('/api/v1/users/info', env.BACKEND_URL), {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    if (res.status === 401 || res.status === 403) return null;
    if (!res.ok) return undefined;
    return displayName((await res.json()) as Parameters<typeof displayName>[0]);
  } catch {
    return undefined;
  }
}

const finite = (n: unknown, lim: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= lim;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/presence') {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const room = ROOM_SET.has(url.searchParams.get('room') ?? '') ? url.searchParams.get('room')! : DEFAULT_ROOM;
      const forward = new URL(req.url);
      forward.searchParams.set('room', room);
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(new Request(forward, req));
    }
    if (url.pathname.startsWith('/api/')) return toBackend(req, url, env);
    if (url.pathname === '/ice') {
      return Response.json({ iceServers: await iceServers(env) }, { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/rooms') {
      const stored = await env.LOBBY.get(env.LOBBY.idFromName('lobby')).counts();
      const counts = Object.fromEntries(ROOM_IDS.map((id) => [id, stored[id] ?? 0]));
      return Response.json({ capacity: CAPACITY, counts }, { headers: { 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async alarm() {
    const now = Date.now();
    for (const ws of this.sockets()) {
      const a = this.attachment(ws)!;
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      if (now - Math.max(lastPing, a.joined, a.lastMove) > STALE_MS) {
        try { ws.close(4000, 'Stale'); } catch { /* already gone */ }
        await this.depart(ws);
      }
    }
    const live = this.sockets();
    if (live.length) {
      // refresh the lobby so a room that is restarted mid-visit doesn't leave a stale count
      await this.report(this.attachment(live[0])!.room);
      await this.ctx.storage.setAlarm(now + SWEEP_MS);
    }
  }

  async fetch(req: Request): Promise<Response> {
    const params = new URL(req.url).searchParams;
    const room = params.get('room') ?? DEFAULT_ROOM;
    const who = params.get('who'), dress = params.get('dress');
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const others = this.sockets();
    if (others.length > CAPACITY) {
      server.send(JSON.stringify({ type: 'full' }));
      server.close(1000, 'Full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const v: Visitor = {
      id: crypto.randomUUID().slice(0, 8),
      name: Math.floor(Math.random() * NAME_COUNT),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      x: (Math.random() - 0.5) * 1.6, z: 7 + Math.random(), yaw: Math.PI,
      pose: 'idle',
      seat: null,
      who: isWho(who) ? who : 'monk',
      dress: isDress(dress) ? dress : 'tibetan',
    };
    server.serializeAttachment({ room, v, lastMove: 0, joined: Date.now() } satisfies Attachment);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP_MS);
    const visitors = this.sockets().map((ws) => this.attachment(ws)?.v).filter((x): x is Visitor => !!x);
    server.send(JSON.stringify({ type: 'snapshot', room, selfId: v.id, capacity: CAPACITY, visitors }));
    this.broadcast({ type: 'join', visitor: v }, server);
    await this.report(room);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const a = this.attachment(ws);
    if (!a || typeof raw !== 'string') return;
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const v = a.v;
    switch (m.type) {
      case 'move': {
        const now = Date.now();
        if (now - a.lastMove < 60) return;
        if (!finite(m.x, 40) || !finite(m.z, 40) || !finite(m.yaw, 100) || !POSES.has(m.pose)) return;
        a.lastMove = now;
        Object.assign(v, { x: m.x, z: m.z, yaw: m.yaw, pose: m.pose });
        if (STEPPING.has(m.pose) && v.seat !== null) {
          v.seat = null;
          this.broadcast({ type: 'seat', id: v.id, seat: null }, ws);
        }
        ws.serializeAttachment(a);
        this.broadcast({ type: 'move', id: v.id, x: v.x, z: v.z, yaw: v.yaw, pose: v.pose }, ws);
        break;
      }
      case 'look':
        // a change of dress: kept with the visitor for newcomers' snapshots, and shown to everyone now
        if (!isWho(m.who) || !isDress(m.dress) || (m.who === v.who && m.dress === v.dress)) break;
        Object.assign(v, { who: m.who, dress: m.dress });
        ws.serializeAttachment(a);
        this.broadcast({ type: 'look', id: v.id, who: v.who, dress: v.dress }, ws);
        break;
      case 'act':
        if (ACTS.has(m.act)) {
          this.broadcast({
            type: 'act', id: v.id, act: m.act,
            style: BOW_STYLES.has(m.style) ? m.style : undefined,
            item: isFlower(m.item) ? m.item : undefined,
            at: point(m.at),
          }, ws);
        }
        break;
      case 'seat': {
        const seat = m.seat;
        // each temple has its own cushions, some held by resident practitioners
        const seating = SEATING[parseRoom(a.room)!.temple];
        const taken = seating.residents.includes(seat) || this.sockets().some((s) => s !== ws && this.attachment(s)?.v.seat === seat);
        if (!Number.isInteger(seat) || seat < 0 || seat >= seating.cushions || taken) {
          ws.send(JSON.stringify({ type: 'seat-unavailable' }));
          break;
        }
        v.seat = seat;
        ws.serializeAttachment(a);
        ws.send(JSON.stringify({ type: 'seat-granted', seat }));
        this.broadcast({ type: 'seat', id: v.id, seat }, ws);
        break;
      }
      case 'stand':
        v.seat = null;
        ws.serializeAttachment(a);
        this.broadcast({ type: 'seat', id: v.id, seat: null }, ws);
        break;
      case 'voice': {
        const state = m.state === 2 ? 2 : m.state === 1 ? 1 : 0;
        if (state === (v.voice ?? 0)) break;
        v.voice = state;
        ws.serializeAttachment(a);
        this.broadcast({ type: 'voice', id: v.id, state }, ws);
        break;
      }
      case 'rtc': {
        // relay connection setup to one other visitor in this room, never to oneself
        if (typeof m.to !== 'string' || m.to === v.id || !m.data || typeof m.data !== 'object') break;
        const data = JSON.stringify(m.data);
        if (data.length > RTC_MAX) break;
        const peer = this.sockets().find((s) => this.attachment(s)?.v.id === m.to);
        try { peer?.send(`{"type":"rtc","from":${JSON.stringify(v.id)},"data":${data}}`); } catch { /* peer closing */ }
        break;
      }
      case 'auth': {
        // signed in (a backend access token) or out (null): the name over the visitor follows,
        // checked with the backend, so nobody can show a name that isn't theirs
        if (m.token === null) {
          a.authSeq = (a.authSeq ?? 0) + 1;
          if (v.display === undefined) { ws.serializeAttachment(a); break; }
          delete v.display;
          ws.serializeAttachment(a);
          this.broadcast({ type: 'name', id: v.id, display: null });
          break;
        }
        const now = Date.now();
        if (typeof m.token !== 'string' || !m.token || m.token.length > TOKEN_MAX || now - (a.authAt ?? 0) < AUTH_GAP_MS) break;
        const seq = (a.authSeq ?? 0) + 1;
        Object.assign(a, { authAt: now, authSeq: seq });
        ws.serializeAttachment(a);
        const name = await nameFor(m.token, this.env);
        // the visitor may have moved, left or signed out while the backend answered: start from now
        const fresh = this.attachment(ws);
        if (name === undefined || !fresh || fresh.gone || fresh.authSeq !== seq) break;
        if ((fresh.v.display ?? null) === name) break;
        if (name) fresh.v.display = name;
        else delete fresh.v.display;
        ws.serializeAttachment(fresh);
        this.broadcast({ type: 'name', id: fresh.v.id, display: name });
        break;
      }
      case 'leave':
        ws.close(1000, 'Leaving');
        await this.depart(ws);
        break;
    }
  }

  async webSocketClose(ws: WebSocket) { await this.depart(ws); }
  async webSocketError(ws: WebSocket) { await this.depart(ws); }

  private async depart(ws: WebSocket) {
    const a = this.attachment(ws);
    if (!a || (a as Attachment & { gone?: boolean }).gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.broadcast({ type: 'leave', id: a.v.id }, ws);
    await this.report(a.room, ws);
  }

  private attachment(ws: WebSocket) {
    return ws.deserializeAttachment() as (Attachment & { gone?: boolean }) | null;
  }

  /** live sockets, excluding ones that already left */
  private sockets() {
    return this.ctx.getWebSockets().filter((ws) => !this.attachment(ws)?.gone);
  }

  private broadcast(msg: object, except?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.sockets()) {
      if (ws === except) continue;
      try { ws.send(data); } catch { /* socket already closing */ }
    }
  }

  private async report(room: string, leaving?: WebSocket) {
    const n = this.sockets().filter((ws) => ws !== leaving).length;
    await this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby')).setCount(room, n);
  }
}

/** keeps the visitor count of every room for the room picker; rooms re-report on each sweep */
export class Lobby extends DurableObject<Env> {
  async setCount(room: string, n: number) {
    if (n > 0) await this.ctx.storage.put(room, { n, at: Date.now() });
    else await this.ctx.storage.delete(room);
  }

  async counts(): Promise<Record<string, number>> {
    const fresh = Date.now() - SWEEP_MS * 2.5;
    const out: Record<string, number> = {};
    for (const [room, e] of await this.ctx.storage.list<{ n: number; at: number }>()) {
      if (e.at >= fresh) out[room] = e.n;
    }
    return out;
  }
}
