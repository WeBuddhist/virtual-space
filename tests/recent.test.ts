import { describe, expect, it } from 'vitest';
import { sharedSeconds } from '../shared/api';
import { Recent, RECENT_MAX } from '../worker/recent';

function backend() {
  const b = {
    asked: 0,
    status: 200,
    ask: async () => {
      b.asked++;
      return new Response(JSON.stringify({ n: b.asked }), { status: b.status, headers: { 'content-type': 'application/json', 'set-cookie': 'x=1' } });
    },
  };
  return b;
}

describe('public answers shared by visitors in the Worker', () => {
  it('keeps the events list a minute for those not signed in, and nothing asked with a sign-in', () => {
    expect(sharedSeconds('GET', '/api/v1/events', false)).toBe(60);
    expect(sharedSeconds('GET', '/api/v1/events', true)).toBe(0);
    expect(sharedSeconds('GET', '/api/v1/users/info', false)).toBe(0);
    expect(sharedSeconds('POST', '/api/v1/auth/login', false)).toBe(0);
  });

  it('asks once while the answer is fresh, then again', async () => {
    let now = 0;
    const r = new Recent(() => now);
    const b = backend();
    expect(await (await r.through('/e', 60, b.ask)).json()).toEqual({ n: 1 });
    now = 59_000;
    const again = await r.through('/e', 60, b.ask);
    expect(await again.json()).toEqual({ n: 1 });
    expect(again.headers.get('cache-control')).toBe('public, max-age=1');
    expect(again.headers.get('content-type')).toBe('application/json');
    // only the body and its type pass on
    expect(again.headers.has('set-cookie')).toBe(false);
    now = 60_000;
    expect(await (await r.through('/e', 60, b.ask)).json()).toEqual({ n: 2 });
    expect(b.asked).toBe(2);
  });

  it('asks once for visitors who arrive together', async () => {
    const r = new Recent(() => 0);
    const b = backend();
    const all = await Promise.all([1, 2, 3].map(() => r.through('/e', 60, b.ask)));
    expect(b.asked).toBe(1);
    for (const res of all) expect(await res.json()).toEqual({ n: 1 });
  });

  it('keeps no failure: the next visitor asks again', async () => {
    const r = new Recent(() => 0);
    const b = backend();
    b.status = 503;
    const res = await r.through('/e', 60, b.ask);
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    b.status = 200;
    expect((await r.through('/e', 60, b.ask)).status).toBe(200);
    expect(b.asked).toBe(2);
  });

  it('passes on a backend that cannot be reached, and asks again next time', async () => {
    const r = new Recent(() => 0);
    await expect(r.through('/e', 60, async () => { throw new Error('down'); })).rejects.toThrow('down');
    const b = backend();
    expect((await r.through('/e', 60, b.ask)).status).toBe(200);
  });

  it('keeps a bounded number of answers', async () => {
    const r = new Recent(() => 0);
    const b = backend();
    for (let i = 0; i <= RECENT_MAX; i++) await r.through(`/e?skip=${i}`, 60, b.ask);
    expect(b.asked).toBe(RECENT_MAX + 1);
    // the first went to make room; the last is still kept
    await r.through(`/e?skip=${RECENT_MAX}`, 60, b.ask);
    expect(b.asked).toBe(RECENT_MAX + 1);
    await r.through('/e?skip=0', 60, b.ask);
    expect(b.asked).toBe(RECENT_MAX + 2);
  });
});
