// What is on: the public events on WeBuddhist (the backend's /events, passed through by the
// Worker and shared by visitors for a minute), sorted for the notice board at each temple.
// An event is held at a temple when the backend places it there, by its map point or its
// place name; those come first on that temple's board, and the rest of what is on follows.
// Nothing here touches the page, so it is tested in plain Node (tests/events.test.ts).

import type { TempleId } from '../shared/rooms';

// ---- what the backend sends (EventSummaryDTO; only what the board uses) ----

interface ApiText { name?: string | null; description?: string | null; language?: string | null }
interface ApiLink { url?: string | null; label?: string | null; language?: string | null; display_order?: number | null; type?: string | null }
export interface ApiEvent {
  id: string;
  group_name?: string | null;
  group_avatar_url?: string | null;
  location?: { name?: string | null; latitude?: number | null; longitude?: number | null } | null;
  /** the first start and the last end, in UTC */
  start_date: string;
  end_date: string;
  /** the event's own zone, and its daily hours there ("09:00", "17:00") */
  timezone?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  is_one_day?: boolean | null;
  is_recurring?: boolean | null;
  recurrence?: { frequency?: string | null } | null;
  event_format?: string | null;
  /** one text, or one per language */
  metadata?: ApiText | ApiText[] | null;
  youtube?: ApiLink[] | null;
  links?: ApiLink[] | null;
  image?: { thumbnail?: string | null; medium?: string | null; original?: string | null } | null;
}

// ---- what the board shows ----

export type Format = 'online' | 'offline' | 'hybrid';

export interface TempleEvent {
  id: string;
  title: string;
  /** Markdown, as written on webuddhist.com */
  description: string;
  group: string | null;
  groupAvatar: string | null;
  /** where it is held, as the backend names it */
  place: string | null;
  /** the temple here it is held at, if it is one of them */
  temple: TempleId | null;
  /** the first start and the last end, in ms */
  start: number;
  end: number;
  timeZone: string;
  /** for an event over several days: its hours each day, in minutes after midnight where it is held */
  daily: { from: number; to: number } | null;
  repeats: 'weekly' | 'monthly' | 'yearly' | 'daily' | null;
  format: Format;
  /** YouTube videos to watch, each once */
  videos: { id: string; label: string; language: string | null }[];
  /** other pages about it (http and https only) */
  links: { url: string; label: string }[];
  image: { thumb: string | null; medium: string | null };
}

/** where a temple really is: its map point and the names a place there goes by */
export interface Whereabouts { id: TempleId; lat: number; lon: number; names: string[] }

/** an event this close to a temple (km) is held at it */
export const NEAR_KM = 2.5;

/** "Tōdai-ji", "Todaiji", "TODAI JI" → "todaiji": names compared without case, marks or spacing */
export const squash = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** great-circle distance in km */
export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The temple an event is held at: one near its map point, else one its place is named after.
 * An event placed somewhere else is not moved here by its title; one with no place at all
 * may be ("Bodhgaya 2026").
 */
export function templeOf(e: ApiEvent, title: string, temples: Whereabouts[]): TempleId | null {
  const loc = e.location;
  const lat = loc?.latitude, lon = loc?.longitude;
  if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
    let best: { id: TempleId; km: number } | null = null;
    for (const t of temples) {
      const km = kmBetween({ lat, lon }, t);
      if (km <= NEAR_KM && (!best || km < best.km)) best = { id: t.id, km };
    }
    if (best) return best.id;
  }
  const named = (text: string) => {
    const s = squash(text);
    return s ? temples.find((t) => t.names.some((n) => s.includes(squash(n))))?.id ?? null : null;
  };
  if (loc?.name?.trim()) return named(loc.name);
  return named(title);
}

/** the backend's language codes are upper case: EN, BO, HI… */
const textIn = (texts: ApiText[], lang: string) => texts.find((m) => m.language?.toUpperCase() === lang.toUpperCase() && m.name?.trim());

/** the event's text in the visitor's language, else English, else whatever it has */
export function textFor(e: ApiEvent, lang: string): ApiText {
  const texts = [e.metadata ?? []].flat().filter((m): m is ApiText => !!m);
  return textIn(texts, lang) ?? textIn(texts, 'EN') ?? texts.find((m) => m.name?.trim()) ?? {};
}

/** a YouTube video's id from any of its usual addresses; null for anything else */
export function youtubeId(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.pathname === '/watch' ? u.searchParams.get('v') : /^\/(?:embed|live|shorts|v)\/([^/]+)/.exec(u.pathname)?.[1] ?? null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** the player for a video, from YouTube's privacy-enhanced address (no cookies until it plays) */
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** a link worth offering: an ordinary web address */
const webUrl = (url?: string | null) => {
  try {
    const u = new URL(url ?? '');
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
};

/** "09:00" → 540; null for anything else */
export function minutesOf(hhmm?: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

const validZone = (z?: string | null) => {
  if (!z) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: z });
    return z;
  } catch {
    return null;
  }
};

const FORMATS: readonly string[] = ['online', 'offline', 'hybrid'];
const REPEATS = { WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly', DAILY: 'daily' } as const;

/** one backend event as the board shows it, in the visitor's language; null if it can't be read */
export function readEvent(e: ApiEvent, lang: string, temples: Whereabouts[]): TempleEvent | null {
  const start = Date.parse(e.start_date), end = Date.parse(e.end_date);
  const text = textFor(e, lang);
  const title = text.name?.trim();
  if (!e.id || !title || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const from = minutesOf(e.start_time), to = minutesOf(e.end_time);
  // the same hours each day matter only for an event that runs over several days
  const daily = !e.is_one_day && end - start > 24 * 3600_000 && from !== null && to !== null && from !== to ? { from, to } : null;
  const order = (a: ApiLink, b: ApiLink) => (a.display_order ?? 0) - (b.display_order ?? 0);
  // videos come from the event's YouTube list and its links of the video kind; each one once
  const videos: TempleEvent['videos'] = [];
  for (const v of [...(e.youtube ?? []).slice().sort(order), ...(e.links ?? []).filter((l) => l.type === 'video').sort(order)]) {
    const id = youtubeId(v.url ?? '');
    if (id && !videos.some((x) => x.id === id)) videos.push({ id, label: v.label?.trim() || title, language: v.language?.toUpperCase() || null });
  }
  const links: TempleEvent['links'] = [];
  for (const l of (e.links ?? []).slice().sort(order)) {
    const url = webUrl(l.url);
    if (url && !youtubeId(url) && !links.some((x) => x.url === url)) links.push({ url, label: l.label?.trim() || new URL(url).hostname });
  }
  const freq = e.recurrence?.frequency?.toUpperCase() as keyof typeof REPEATS | undefined;
  return {
    id: e.id,
    title,
    description: text.description?.trim() ?? '',
    group: e.group_name?.trim() || null,
    groupAvatar: webUrl(e.group_avatar_url),
    place: e.location?.name?.trim() || null,
    temple: templeOf(e, title, temples),
    start,
    end,
    timeZone: validZone(e.timezone) ?? 'UTC',
    daily,
    repeats: e.is_recurring && freq && freq in REPEATS ? REPEATS[freq] : null,
    format: FORMATS.includes(e.event_format ?? '') ? (e.event_format as Format) : 'offline',
    videos,
    links,
    image: { thumb: webUrl(e.image?.thumbnail), medium: webUrl(e.image?.medium ?? e.image?.original) },
  };
}

/** minutes after midnight, and the date, in a zone at an instant */
export function localClock(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { minutes: get('hour') * 60 + get('minute'), day: `${get('year')}-${get('month')}-${get('day')}` };
}

export type Phase = 'live' | 'soon' | 'later' | 'ended';

/**
 * Where an event stands at `now`: on (`live`), opening within the next day (`soon`), further
 * off (`later`), or over. `next` is when it is next on, `until` when the part under way ends.
 * An event over several days is on only in its hours each day; between them it is `soon`.
 */
export function phaseOf(e: Pick<TempleEvent, 'start' | 'end' | 'daily' | 'timeZone'>, now: number): { phase: Phase; next: number; until: number } {
  if (now >= e.end) return { phase: 'ended', next: e.end, until: e.end };
  const ahead = (next: number) => ({ phase: (next - now <= 24 * 3600_000 ? 'soon' : 'later') as Phase, next, until: e.end });
  if (now < e.start) return ahead(e.start);
  if (!e.daily) return { phase: 'live', next: now, until: e.end };
  const { from, to } = e.daily;
  const m = localClock(now, e.timeZone).minutes;
  // hours that run past midnight (21:00 – 01:00) are on either side of it
  const open = from < to ? m >= from && m < to : m >= from || m < to;
  const minute = 60_000;
  if (open) {
    const left = (to - m + 1440) % 1440 || 1440;
    return { phase: 'live', next: now, until: Math.min(e.end, now + left * minute) };
  }
  const next = now + ((from - m + 1440) % 1440) * minute;
  return next >= e.end ? { phase: 'ended', next: e.end, until: e.end } : ahead(next);
}

/** what the board at `temple` shows: what is held here, then what is on elsewhere; each on now first, then soonest */
export function boardFor(events: TempleEvent[], temple: TempleId, now: number) {
  const rank = { live: 0, soon: 1, later: 2, ended: 3 };
  const on = events
    .map((e) => ({ e, p: phaseOf(e, now) }))
    .filter((x) => x.p.phase !== 'ended')
    .sort((a, b) => rank[a.p.phase] - rank[b.p.phase] || a.p.next - b.p.next || a.e.title.localeCompare(b.e.title));
  return {
    here: on.filter((x) => x.e.temple === temple).map((x) => x.e),
    elsewhere: on.filter((x) => x.e.temple !== temple).map((x) => x.e),
  };
}

/**
 * The events on now and coming up, from the backend through the Worker. They are asked for
 * without a sign-in, so the answer is the same for everyone and the Worker can share it.
 */
export async function fetchEvents(fetcher: typeof fetch = fetch): Promise<ApiEvent[]> {
  const res = await fetcher('/api/v1/events?limit=50', { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`events: ${res.status}`);
  const body = (await res.json()) as { events?: unknown } | null;
  return Array.isArray(body?.events) ? (body.events as ApiEvent[]) : [];
}

/** the backend's events as the board shows them, in the visitor's language */
export const readEvents = (raw: ApiEvent[], lang: string, temples: Whereabouts[]) =>
  raw.map((e) => readEvent(e, lang, temples)).filter((e): e is TempleEvent => !!e);
