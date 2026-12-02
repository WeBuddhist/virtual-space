// The notice board's side of the page: it fetches what is on (src/events.ts), writes the
// board in the temple (src/noticeboard.ts), and fills its sheet: a list of the events, held
// here first, and for each one its pamphlet (picture, when and where, what it is about,
// links) with its videos to watch right there.

import { TEMPLE_IDS } from '../shared/rooms';
import { boardFor, embedUrl, fetchEvents, localClock, phaseOf, readEvents, watchUrl, type ApiEvent, type TempleEvent, type Whereabouts } from './events';
import { getLang, onLangChange, t } from './i18n';
import { renderMarkdown } from './kit/markdown';
import { BOARD_LINES, type NoticeBoard } from './noticeboard';
import { TEMPLES } from './rooms';
import type { TempleDef } from './rooms/types';

/** how often to ask what is on (the Worker shares one answer a minute among visitors) */
const REFRESH_MS = 5 * 60_000;
/** how often the board is written afresh, so "in 5 min" and "live" stay true */
const REDRAW_MS = 30_000;

export interface EventsUiOptions {
  dialog: HTMLDialogElement;
  temple: TempleDef;
  board: NoticeBoard;
  /** a video started (true) or stopped (false) playing over the temple */
  onVideo(playing: boolean): void;
  /** an event held here is live: tell the visitor (once per event) */
  onLiveHere(title: string): void;
}

type El = HTMLElement;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string | null | false)[]) {
  const el = document.createElement(tag);
  const { class: cls, ...rest } = props;
  if (cls) el.className = cls;
  Object.assign(el, rest);
  for (const k of kids) if (k) el.append(k);
  return el;
}
const svg = (d: string) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.innerHTML = `<path d="${d}" />`;
  return s;
};
const PLAY = 'M8 5.5v13l11-6.5z';
const CHEVRON = 'M9 5l7 7-7 7';

const locale = () => (getLang() === 'bo' ? 'bo' : undefined);
const fmt = (o: Intl.DateTimeFormatOptions, timeZone?: string) => new Intl.DateTimeFormat(locale(), { ...o, timeZone });
const clock = (at: number, timeZone?: string) => fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZone).format(at);
const dayOf = (at: number, timeZone?: string) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }, timeZone).format(at);
const zoneName = (at: number, timeZone: string) =>
  fmt({ timeZoneName: 'short' }, timeZone).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
const visitorZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const sameOffset = (a: string, b: string, at: number) => {
  const x = localClock(at, a), y = localClock(at, b);
  return x.minutes === y.minutes && x.day === y.day;
};

/** a short "when" in the visitor's own time: Live now, In 20 min, Today 18:00, Tomorrow 06:00, Sat 5 Dec 21:00 */
export function whenLabel(e: TempleEvent, now: number) {
  const p = phaseOf(e, now);
  if (p.phase === 'live') return t('evLive');
  const mins = Math.round((p.next - now) / 60_000);
  if (mins < 60) return t('evInMinutes', { n: Math.max(1, mins) });
  const zone = visitorZone();
  const day = (at: number) => localClock(at, zone).day;
  const time = clock(p.next);
  if (day(p.next) === day(now)) return t('evToday', { time });
  if (day(p.next) === day(now + 86_400_000)) return t('evTomorrow', { time });
  return `${dayOf(p.next)} ${time}`;
}

export function eventsUi(o: EventsUiOptions) {
  const whereabouts: Whereabouts[] = TEMPLE_IDS.map((id) => ({ id, ...TEMPLES[id].where }));
  const here = o.temple.id;
  const list = document.getElementById('ev-list')!;
  const page = document.getElementById('ev-page')!;
  const back = document.getElementById('ev-back')!;
  let raw: ApiEvent[] = [];
  let events: TempleEvent[] = [];
  let state: 'loading' | 'ready' | 'failed' = 'loading';
  /** the event whose pamphlet is open, and whether one of its videos is playing */
  let reading: string | null = null;
  let playing = false;
  const announced = new Set<string>();

  async function load() {
    try {
      raw = await fetchEvents();
      state = 'ready';
    } catch {
      // keep what was there; with nothing yet, say so
      if (state !== 'ready') state = 'failed';
    }
    read();
  }

  /** the events in the visitor's language, the board and (if open) the list written afresh */
  function read() {
    events = readEvents(raw, getLang(), whereabouts);
    redraw();
    // an open pamphlet is left as it is: a video playing on it plays on
    if (o.dialog.open && !reading) renderList();
  }

  function redraw() {
    const now = Date.now();
    const b = boardFor(events, here, now);
    const all = [...b.here, ...b.elsewhere];
    const action = matchMedia('(pointer: coarse)').matches ? t('evTap') : t('evClick');
    o.board.draw({
      heading: t('evTitle'),
      empty: state === 'failed' ? t('evFailed') : state === 'loading' ? t('evLoading') : t('evNone'),
      footer: all.length > BOARD_LINES ? `${t('evMore', { n: all.length - BOARD_LINES })} · ${action}` : all.length ? action : '',
      lines: all.slice(0, BOARD_LINES).map((e) => ({ title: e.title, when: whenLabel(e, now), live: phaseOf(e, now).phase === 'live', here: e.temple === here })),
    });
    // an event held here going live is news to whoever is in the temple
    for (const e of b.here) {
      if (phaseOf(e, now).phase === 'live' && !announced.has(e.id)) {
        announced.add(e.id);
        o.onLiveHere(e.title);
      }
    }
  }

  // ---- the list ----
  function row(e: TempleEvent, now: number) {
    const live = phaseOf(e, now).phase === 'live';
    const thumb = e.image.thumb ? h('img', { class: 'ev-thumb', src: e.image.thumb, alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'ev-thumb none' });
    if (thumb instanceof HTMLImageElement) thumb.onerror = () => thumb.replaceWith(h('span', { class: 'ev-thumb none' }));
    const sub = [e.group, e.place ?? (e.format === 'online' ? t('evOnline') : null)].filter(Boolean).join(' · ');
    const b = h('button', { class: `ev-row${live ? ' live' : ''}` },
      thumb,
      h('span', { class: 'ev-text' },
        h('small', { class: 'ev-when' }, whenLabel(e, now)),
        h('strong', {}, e.title),
        sub && h('small', {}, sub)),
      svg(CHEVRON));
    b.addEventListener('click', () => openEvent(e.id));
    return b;
  }

  function renderList() {
    reading = null;
    stopVideo();
    page.hidden = true;
    page.replaceChildren();
    back.hidden = true;
    list.hidden = false;
    const now = Date.now();
    const b = boardFor(events, here, now);
    const out: (El | false)[] = [];
    if (state === 'loading' && !events.length) out.push(h('p', { class: 'sub' }, t('evLoading')));
    else if (state === 'failed' && !events.length) {
      const retry = h('button', { class: 'link' }, t('evRetry'));
      retry.addEventListener('click', () => { state = 'loading'; renderList(); void load(); });
      out.push(h('p', { class: 'sub' }, t('evFailed'), ' ', retry));
    } else if (!b.here.length && !b.elsewhere.length) out.push(h('p', { class: 'sub' }, t('evNone')));
    else {
      if (b.here.length) out.push(h('h4', {}, t('evHere')), h('div', { class: 'list ev-list' }, ...b.here.map((e) => row(e, now))));
      else out.push(h('p', { class: 'sub' }, t('evNoneHere')));
      if (b.elsewhere.length) out.push(h('h4', {}, t('evElsewhere')), h('div', { class: 'list ev-list' }, ...b.elsewhere.map((e) => row(e, now))));
    }
    list.replaceChildren(...out.filter((x): x is El => !!x));
  }

  // ---- one event's pamphlet ----
  function openEvent(id: string) {
    reading = id;
    renderPage();
    o.dialog.scrollTop = 0;
  }

  function stopVideo() {
    page.querySelector('iframe')?.remove();
    if (playing) {
      playing = false;
      o.onVideo(false);
    }
  }

  function play(media: El, id: string, label: string, after: El) {
    stopVideo();
    const frame = h('iframe', {
      src: embedUrl(id),
      title: label,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowFullscreen: true,
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    media.replaceChildren(frame);
    media.classList.add('playing');
    // some videos can't be played outside YouTube: it is always a click away
    after.replaceChildren(h('a', { class: 'link', href: watchUrl(id), target: '_blank', rel: 'noopener noreferrer' }, t('evYouTube')));
    playing = true;
    o.onVideo(true);
    media.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function renderPage() {
    const e = events.find((x) => x.id === reading);
    if (!e) return renderList();
    stopVideo();
    list.hidden = true;
    page.hidden = false;
    back.hidden = false;
    const now = Date.now();
    const p = phaseOf(e, now);
    const live = p.phase === 'live';

    // the picture, which a video takes the place of
    const media = h('figure', { class: 'ev-media' });
    if (e.image.medium) {
      const img = h('img', { src: e.image.medium, alt: '', decoding: 'async' });
      img.onerror = () => { if (!media.classList.contains('playing')) media.hidden = true; };
      media.append(img);
    } else media.hidden = true;

    const chips = h('div', { class: 'ev-chips' },
      h('span', { class: `chip${live ? ' live' : ''}` }, whenLabel(e, now)),
      h('span', { class: 'chip' }, t(e.format === 'online' ? 'evOnline' : e.format === 'hybrid' ? 'evHybrid' : 'evInPerson')),
      e.repeats && h('span', { class: 'chip' }, t(({ weekly: 'evWeekly', monthly: 'evMonthly', yearly: 'evYearly', daily: 'evDailyRepeat' } as const)[e.repeats])));

    const group = e.group && h('p', { class: 'ev-group' },
      e.groupAvatar ? h('img', { src: e.groupAvatar, alt: '', decoding: 'async' }) : false, e.group);
    if (group) group.querySelector('img')?.addEventListener('error', (ev) => (ev.target as El).remove());

    // when, as it is where it is held, with the visitor's own time beside it if theirs differs
    const tz = e.timeZone;
    const whenLines: string[] = [];
    if (e.daily) {
      const range = fmt({ day: 'numeric', month: 'short' }, tz);
      whenLines.push(range.formatRange(e.start, e.end - 1));
      const at = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      whenLines.push(`${t('evDaily', { from: at(e.daily.from), to: at(e.daily.to) })} (${zoneName(e.start, tz)})`);
    } else {
      const sameDay = localClock(e.start, tz).day === localClock(e.end - 1, tz).day;
      whenLines.push(sameDay
        ? `${dayOf(e.start, tz)}, ${clock(e.start, tz)}–${clock(e.end, tz)} (${zoneName(e.start, tz)})`
        : `${dayOf(e.start, tz)} ${clock(e.start, tz)} – ${dayOf(e.end, tz)} ${clock(e.end, tz)} (${zoneName(e.start, tz)})`);
    }
    const mine = visitorZone();
    if (!sameOffset(mine, tz, now)) {
      const next = live ? p.until : p.next;
      whenLines.push(live ? `${t('evYourTime', { time: `${t('evUntil', { time: clock(next) })}` })}` : t('evYourTime', { time: `${dayOf(next)} ${clock(next)}` }));
    }
    const facts = h('div', { class: 'list ev-facts' },
      h('div', { class: 'row' }, h('span', { class: 'ev-k' }, t('evWhen')), h('span', { class: 'ev-v' }, ...whenLines.flatMap((l, i) => (i ? [h('br'), l] : [l])))),
      h('div', { class: 'row' }, h('span', { class: 'ev-k' }, t('evWhere')), h('span', { class: 'ev-v' }, e.place ?? t('evOnline'))));

    // videos to watch here, the live one first when it is on
    const after = h('p', { class: 'ev-after' });
    const watch = e.videos.length ? [
      h('h4', {}, t('evWatch')),
      h('div', { class: 'list ev-videos' }, ...e.videos.map((v, i) => {
        const lang = v.language ? languageName(v.language) : '';
        const b = h('button', { class: 'row ev-video' }, svg(PLAY),
          h('span', { class: 'two-line' }, h('strong', {}, i === 0 && live ? t('evWatchLive') : v.label), h('small', {}, [i === 0 && live ? v.label : '', lang].filter(Boolean).join(' · '))));
        b.addEventListener('click', () => play(media, v.id, v.label, after));
        return b;
      })),
      after,
    ] : [];

    const about = e.description ? [h('h4', {}, t('evAbout')), h('div', { class: 'ev-about' }, renderMarkdown(e.description))] : [];
    const links = e.links.length ? [
      h('h4', {}, t('evLinks')),
      h('div', { class: 'list' }, ...e.links.map((l) => h('a', { class: 'row ev-link', href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.label, svg(CHEVRON)))),
    ] : [];

    page.replaceChildren(...[media, chips, h('h3', {}, e.title), group, facts, ...watch, ...about, ...links].filter((x): x is El => !!x));
  }

  back.addEventListener('click', () => { renderList(); o.dialog.scrollTop = 0; });
  o.dialog.addEventListener('close', () => { stopVideo(); reading = null; });
  o.dialog.addEventListener('click', (e) => { if (e.target === o.dialog) o.dialog.close(); });
  onLangChange(() => {
    read();
    if (o.dialog.open && reading && !playing) renderPage();
  });

  void load();
  setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
  setInterval(redraw, REDRAW_MS);

  return {
    /** the sheet, at the list of what is on */
    open() {
      renderList();
      if (!o.dialog.open) o.dialog.showModal();
      o.dialog.scrollTop = 0;
      // stale after a long stay: ask again (the board updates when the answer comes)
      if (state !== 'loading') void load();
    },
  };
}

/** the languages events on webuddhist.com are written in, named in each of ours */
const LANGUAGES: Record<string, { en: string; bo: string }> = {
  EN: { en: 'English', bo: 'དབྱིན་ཡིག' },
  BO: { en: 'Tibetan', bo: 'བོད་ཡིག' },
  HI: { en: 'Hindi', bo: 'ཧིན་དི།' },
  MR: { en: 'Marathi', bo: 'མ་ར་ཋི།' },
  ZH: { en: 'Chinese', bo: 'རྒྱ་ཡིག' },
};

/** "EN" → "English", "BO" → "Tibetan"; others as the browser names them, else the code */
function languageName(code: string) {
  const known = LANGUAGES[code.toUpperCase()];
  if (known) return known[getLang()];
  try {
    const name = new Intl.DisplayNames([getLang(), 'en'], { type: 'language', fallback: 'none' }).of(code.toLowerCase());
    return name ?? code;
  } catch {
    return code;
  }
}
