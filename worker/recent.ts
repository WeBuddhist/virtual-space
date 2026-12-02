// Public answers from the backend, kept a short while in this Worker's memory and handed to
// everyone who asks the same thing without signing in (shared/api.ts, SHARED_SECONDS). Visitors
// arriving together share one request to the backend, and a temple full of them asks it once
// a minute. Each Worker instance keeps its own; a new or long-idle one simply asks again.

interface Answer { status: number; type: string | null; body: ArrayBuffer; until: number }

/** the most answers kept at once (requests differ by query string, which a visitor can vary) */
export const RECENT_MAX = 32;

export class Recent {
  private kept = new Map<string, Answer>();
  private asking = new Map<string, Promise<Answer>>();

  constructor(private now: () => number = Date.now) {}

  /**
   * The answer to `key`: a kept one while it is fresh, else the one `ask` gets, which is kept
   * `seconds` if it is a success. Whoever asks while it is on its way waits for it too.
   */
  async through(key: string, seconds: number, ask: () => Promise<Response>): Promise<Response> {
    const fresh = this.kept.get(key);
    if (fresh && fresh.until > this.now()) return reply(fresh, this.now());
    let pending = this.asking.get(key);
    if (!pending) {
      pending = (async () => {
        const res = await ask();
        const body = await res.arrayBuffer();
        const a: Answer = { status: res.status, type: res.headers.get('content-type'), body, until: res.ok ? this.now() + seconds * 1000 : 0 };
        if (res.ok) this.keep(key, a);
        return a;
      })().finally(() => this.asking.delete(key));
      this.asking.set(key, pending);
    }
    return reply(await pending, this.now());
  }

  private keep(key: string, a: Answer) {
    this.kept.delete(key);
    if (this.kept.size >= RECENT_MAX) {
      const now = this.now();
      for (const [k, v] of this.kept) if (v.until <= now) this.kept.delete(k);
      // still full: the longest kept goes first (a Map remembers the order things were set)
      while (this.kept.size >= RECENT_MAX) this.kept.delete(this.kept.keys().next().value!);
    }
    this.kept.set(key, a);
  }
}

/** a fresh copy of an answer: a kept success says how much longer browsers may keep it too; anything else, not at all */
function reply(a: Answer, now: number): Response {
  const left = Math.ceil((a.until - now) / 1000);
  const headers = new Headers({ 'cache-control': left > 0 ? `public, max-age=${left}` : 'no-store' });
  if (a.type) headers.set('content-type', a.type);
  return new Response(a.body.slice(0), { status: a.status, headers });
}
