import { describe, expect, it } from 'vitest';
import { boardFor, embedUrl, fetchEvents, phaseOf, readEvent, readEvents, squash, templeOf, youtubeId, type ApiEvent, type Whereabouts } from '../src/events';

const TEMPLES: Whereabouts[] = [
  { id: 'bodhgaya', lat: 24.6959, lon: 84.9913, names: ['Mahabodhi', 'Bodh Gaya', 'Bodhgaya'] },
  { id: 'tibetan', lat: 12.4296, lon: 75.9656, names: ['Namdroling', 'Bylakuppe'] },
  { id: 'mahayana', lat: 34.689, lon: 135.8398, names: ['Tōdai-ji', 'Todaiji', '東大寺'] },
];

// as the backend sent them on 2 December 2026, cut down
const ITCC: ApiEvent = {
  id: 'aca119ee',
  group_name: 'International Tipitaka Chanting Ceremony (ITCC)',
  location: { name: 'Mahabodhi Temple', latitude: 24.69593, longitude: 84.99139 },
  start_date: '2026-12-03T03:30:00Z', end_date: '2026-12-12T11:30:00Z',
  timezone: 'Asia/Kolkata', start_time: '09:00', end_time: '17:00',
  is_one_day: false, is_recurring: false, event_format: 'hybrid',
  metadata: [
    { name: '21st International Tipitaka Chanting Ceremony', description: '**December 3–11**\n\n- Chanting', language: 'EN' },
    { name: '21वाँ अंतरराष्ट्रीय त्रिपिटक पाठ समारोह', description: '…', language: 'HI' },
  ],
  youtube: [
    { url: 'https://www.youtube.com/watch?v=lVmDCk3nNNY', label: 'Ceremony', language: 'EN', display_order: 2 },
    { url: 'https://www.youtube.com/watch?v=lVmDCk3nNNY', label: 'Ceremony again', language: 'EN', display_order: 1 },
  ],
  links: [],
  image: { thumbnail: 'https://bucket.s3.amazonaws.com/t.webp?X-Amz-Signature=1', medium: 'https://bucket.s3.amazonaws.com/m.webp?X-Amz-Signature=1' },
};
const KINDNESS: ApiEvent = {
  id: 'b722d720',
  location: { name: 'Dalai Lama Temple', latitude: 32.232641, longitude: 76.324286 },
  start_date: '2026-10-27T04:28:00Z', end_date: '2027-01-09T18:29:00Z',
  timezone: 'Asia/Kolkata', start_time: '09:58', end_time: '23:59',
  event_format: 'hybrid',
  metadata: { name: 'Act of kindness', description: 'Small daily good deeds', language: 'EN' },
  youtube: [{ url: 'https://www.youtube.com/watch?v=3MyYwhaf9og', label: 'In Tibetan', language: 'BO', display_order: 3 }],
  links: [
    { type: 'video', url: 'https://youtu.be/wq0qLbYITMY', label: 'test', display_order: 1 },
    { type: 'web', url: 'https://webuddhist.com/', label: 'webuddhist', display_order: 2 },
    { type: 'web', url: 'javascript:alert(1)', label: 'bad', display_order: 3 },
  ],
};
const PRAYERS: ApiEvent = {
  id: '9cf38c1a',
  start_date: '2026-12-03T00:30:00Z', end_date: '2026-12-03T01:30:00Z',
  timezone: 'Asia/Kolkata', start_time: '06:00', end_time: '07:00',
  is_one_day: true, is_recurring: true, recurrence: { frequency: 'WEEKLY' }, event_format: 'online',
  metadata: [{ name: '84000 prayers: Thursday', language: 'EN' }, { name: 'བཀའ་འགྱུར་སྨོན་ལམ།', language: 'BO' }],
};
const at = (iso: string) => Date.parse(iso);

describe('which temple an event is held at', () => {
  const title = (e: ApiEvent) => readEvent(e, 'en', TEMPLES)!.title;
  it('is the one near its map point', () => {
    expect(templeOf(ITCC, title(ITCC), TEMPLES)).toBe('bodhgaya');
  });
  it('is none for a place far from every temple', () => {
    expect(templeOf(KINDNESS, title(KINDNESS), TEMPLES)).toBeNull();
  });
  it('is the one its place is named after, in any spelling or script', () => {
    const named = (name: string) => templeOf({ ...PRAYERS, location: { name } }, 'x', TEMPLES);
    expect(named('Mahabodhi Mahavihara, Gaya')).toBe('bodhgaya');
    expect(named('TODAI JI, Nara')).toBe('mahayana');
    expect(named('東大寺 大仏殿')).toBe('mahayana');
    expect(named('Namdroling Monastery')).toBe('tibetan');
    expect(named('Dharamsala')).toBeNull();
  });
  it('goes by the title only when the event has no place at all', () => {
    expect(templeOf({ ...PRAYERS, location: null }, 'Bodhgaya 2026', TEMPLES)).toBe('bodhgaya');
    expect(templeOf({ ...PRAYERS, location: { name: 'Sarnath' } }, 'From Bodhgaya to Sarnath', TEMPLES)).toBeNull();
  });
  it('ignores a map point of 0, 0 (no point given)', () => {
    expect(templeOf({ ...PRAYERS, location: { name: 'Bodh Gaya', latitude: 0, longitude: 0 } }, 'x', TEMPLES)).toBe('bodhgaya');
  });
  it('squashes names to letters and digits', () => {
    expect(squash('Tōdai-ji')).toBe(squash('TODAIJI'));
  });
});

describe('the Uṣṇīṣavijayā Puja', () => {
  // as the backend sent it on 26 December 2026, cut down
  const PUJA: ApiEvent = {
    id: '923666fb',
    group_name: "Siddhartha's Intent Taiwan",
    location: { name: 'Hua Nan Commercial Bank Corporate Plaza', latitude: 25.034431, longitude: 121.568809 },
    start_date: '2026-12-25T00:00:00Z', end_date: '2027-01-03T09:00:00Z',
    timezone: 'Asia/Taipei', start_time: '08:00', end_time: '17:00',
    is_one_day: false, is_recurring: false, event_format: 'hybrid',
    metadata: [{ name: '13th Ushnishavijya Puja', language: 'EN' }, { name: '第13屆佛頂尊勝佛母法會', language: 'ZH' }],
  };
  const ROOMS: Whereabouts[] = [...TEMPLES, { id: 'ushnisha', lat: 25.034431, lon: 121.568809, names: ['Hua Nan', '華南', 'Ushnisha', 'Uṣṇīṣa', '佛頂尊勝'] }];
  it('goes on the board of its own room, from the hall’s map point', () => {
    expect(templeOf(PUJA, '13th Ushnishavijya Puja', ROOMS)).toBe('ushnisha');
  });
  it('is found by the hall’s name, or by its own title where it has no place', () => {
    expect(templeOf({ ...PUJA, location: { name: '華南銀行總行大樓國際會議中心' } }, 'x', ROOMS)).toBe('ushnisha');
    expect(templeOf({ ...PUJA, location: null }, '13th Ushnishavijya Puja', ROOMS)).toBe('ushnisha');
    expect(templeOf({ ...PUJA, location: null }, '第13屆佛頂尊勝佛母法會', ROOMS)).toBe('ushnisha');
  });
});

describe('reading an event', () => {
  it('takes the text in the visitor’s language, else English', () => {
    expect(readEvent(PRAYERS, 'bo', TEMPLES)!.title).toBe('བཀའ་འགྱུར་སྨོན་ལམ།');
    expect(readEvent(ITCC, 'bo', TEMPLES)!.title).toBe('21st International Tipitaka Chanting Ceremony');
    expect(readEvent(KINDNESS, 'en', TEMPLES)!.description).toBe('Small daily good deeds');
  });
  it('keeps each video once, in the order given, from its YouTube list and its video links', () => {
    expect(readEvent(ITCC, 'en', TEMPLES)!.videos).toEqual([{ id: 'lVmDCk3nNNY', label: 'Ceremony again', language: 'EN' }]);
    expect(readEvent(KINDNESS, 'en', TEMPLES)!.videos.map((v) => v.id)).toEqual(['3MyYwhaf9og', 'wq0qLbYITMY']);
  });
  it('offers only web links, and only http and https ones', () => {
    expect(readEvent(KINDNESS, 'en', TEMPLES)!.links).toEqual([{ url: 'https://webuddhist.com/', label: 'webuddhist' }]);
  });
  it('keeps daily hours for an event over several days, not for one within a day', () => {
    expect(readEvent(ITCC, 'en', TEMPLES)!.daily).toEqual({ from: 540, to: 1020 });
    expect(readEvent(PRAYERS, 'en', TEMPLES)!.daily).toBeNull();
    expect(readEvent(PRAYERS, 'en', TEMPLES)!.repeats).toBe('weekly');
  });
  it('drops what it cannot read', () => {
    expect(readEvent({ ...PRAYERS, metadata: [] }, 'en', TEMPLES)).toBeNull();
    expect(readEvent({ ...PRAYERS, end_date: PRAYERS.start_date }, 'en', TEMPLES)).toBeNull();
    expect(readEvent({ ...PRAYERS, start_date: 'soon' }, 'en', TEMPLES)).toBeNull();
    expect(readEvents([PRAYERS, { ...PRAYERS, metadata: null }], 'en', TEMPLES)).toHaveLength(1);
  });
  it('falls back to UTC for a zone it does not know', () => {
    expect(readEvent({ ...PRAYERS, timezone: 'Mars/Olympus' }, 'en', TEMPLES)!.timeZone).toBe('UTC');
  });
});

describe('YouTube addresses', () => {
  it('reads the usual forms', () => {
    for (const u of ['https://www.youtube.com/watch?v=lVmDCk3nNNY&t=4', 'https://youtu.be/lVmDCk3nNNY?si=x', 'https://m.youtube.com/watch?v=lVmDCk3nNNY',
      'https://www.youtube.com/live/lVmDCk3nNNY', 'https://youtube.com/shorts/lVmDCk3nNNY', 'https://www.youtube-nocookie.com/embed/lVmDCk3nNNY']) {
      expect(youtubeId(u)).toBe('lVmDCk3nNNY');
    }
  });
  it('turns down everything else', () => {
    for (const u of ['https://vimeo.com/123', 'https://youtube.com.evil.com/watch?v=lVmDCk3nNNY', 'https://www.youtube.com/watch?v=short', 'javascript:alert(1)', 'not a url']) {
      expect(youtubeId(u)).toBeNull();
    }
  });
  it('plays from the privacy-enhanced address', () => {
    expect(embedUrl('lVmDCk3nNNY')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/lVmDCk3nNNY\?/);
  });
});

describe('when an event is on', () => {
  const itcc = readEvent(ITCC, 'en', TEMPLES)!;
  it('is on within its hours on each of its days, and not between them', () => {
    // 09:00–17:00 in India is 03:30–11:30 UTC
    expect(phaseOf(itcc, at('2026-12-05T06:00:00Z')).phase).toBe('live');
    expect(phaseOf(itcc, at('2026-12-05T06:00:00Z')).until).toBe(at('2026-12-05T11:30:00Z'));
    const night = phaseOf(itcc, at('2026-12-05T15:00:00Z'));
    expect(night.phase).toBe('soon');
    expect(night.next).toBe(at('2026-12-06T03:30:00Z'));
  });
  it('is coming up before its first day, and over after its last', () => {
    expect(phaseOf(itcc, at('2026-12-02T12:00:00Z')).phase).toBe('soon');
    expect(phaseOf(itcc, at('2026-11-20T12:00:00Z')).phase).toBe('later');
    expect(phaseOf(itcc, at('2026-12-12T11:30:00Z')).phase).toBe('ended');
    // after the last day's hours, there is no next day
    expect(phaseOf({ ...itcc, end: at('2026-12-12T11:30:00Z') }, at('2026-12-12T12:00:00Z')).phase).toBe('ended');
  });
  it('handles hours that run past midnight', () => {
    const late = { start: at('2026-12-01T00:00:00Z'), end: at('2026-12-30T00:00:00Z'), timeZone: 'UTC', daily: { from: 21 * 60, to: 60 } };
    expect(phaseOf(late, at('2026-12-05T23:30:00Z')).phase).toBe('live');
    expect(phaseOf(late, at('2026-12-06T00:30:00Z')).phase).toBe('live');
    expect(phaseOf(late, at('2026-12-06T00:30:00Z')).until).toBe(at('2026-12-06T01:00:00Z'));
    expect(phaseOf(late, at('2026-12-06T12:00:00Z')).next).toBe(at('2026-12-06T21:00:00Z'));
  });
  it('is on from start to end for an event within a day', () => {
    const p = readEvent(PRAYERS, 'en', TEMPLES)!;
    expect(phaseOf(p, at('2026-12-03T01:00:00Z')).phase).toBe('live');
    expect(phaseOf(p, at('2026-12-03T01:30:00Z')).phase).toBe('ended');
  });
});

describe('the board at a temple', () => {
  const events = readEvents([KINDNESS, PRAYERS, ITCC], 'en', TEMPLES);
  it('shows what is held here first, then what is on elsewhere, on-now first, then soonest', () => {
    const b = boardFor(events, 'bodhgaya', at('2026-12-03T01:00:00Z'));
    expect(b.here.map((e) => e.id)).toEqual(['aca119ee']);
    // both on now: by when they are next on (now), then by title
    expect(b.elsewhere.map((e) => e.id)).toEqual(['9cf38c1a', 'b722d720']);
  });
  it('leaves out what is over, and puts what opens sooner first', () => {
    // 06:30 in India: the chanting opens at 09:00, the kindness at 09:58; the prayers are over
    const b = boardFor(events, 'mahayana', at('2026-12-04T01:00:00Z'));
    expect(b.here).toEqual([]);
    expect(b.elsewhere.map((e) => e.id)).toEqual(['aca119ee', 'b722d720']);
  });
});

describe('fetching events', () => {
  it('asks the Worker for the public list, signed in or not', async () => {
    let asked: [string, RequestInit | undefined] | null = null;
    const fake = (async (url: string, init?: RequestInit) => {
      asked = [url, init];
      return Response.json({ events: [ITCC], total: 1 });
    }) as unknown as typeof fetch;
    expect(await fetchEvents(fake)).toHaveLength(1);
    expect(asked![0]).toBe('/api/v1/events?limit=50');
    expect(new Headers(asked![1]?.headers).has('authorization')).toBe(false);
  });
  it('fails on an error, and reads a strange answer as none', async () => {
    await expect(fetchEvents((async () => new Response('no', { status: 502 })) as unknown as typeof fetch)).rejects.toThrow();
    expect(await fetchEvents((async () => Response.json({ events: 'x' })) as unknown as typeof fetch)).toEqual([]);
  });
});
