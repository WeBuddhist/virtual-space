// Calls to the WeBuddhist backend (the API behind webuddhist.com). The Worker passes them
// through at /api (shared/api.ts), so they are same-origin here, as they are on the web.

/** an answer from the backend other than success; status 0 is no answer at all (offline) */
export class BackendError extends Error {
  constructor(public status: number, public detail: string) {
    super(`${status} ${detail}`);
  }
}

/** FastAPI's `detail`: a sentence, or a list of what failed validation */
function detailOf(data: unknown): string | null {
  const d = (data as { detail?: unknown; message?: unknown } | null)?.detail ?? (data as { message?: unknown } | null)?.message;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string })?.msg ?? '').filter(Boolean).join('; ') || null;
  return null;
}

export async function api<T>(method: 'GET' | 'POST', path: string, o: { body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  } catch {
    throw new BackendError(0, 'offline');
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) throw new BackendError(res.status, detailOf(data) ?? res.statusText);
  return data as T;
}

export interface Names { first_name?: string; last_name?: string }
/** "Tenzin Dolma Lhamo" → first "Tenzin", last "Dolma Lhamo", as webuddhist.com splits a provider's name */
export function splitName(name?: string | null): Names {
  const n = name?.trim();
  if (!n) return {};
  const space = n.indexOf(' ');
  if (space === -1) return { first_name: n };
  return { first_name: n.slice(0, space), last_name: n.slice(space + 1).trim() };
}

/** when a JWT expires, in ms since 1970; null when it doesn't say (or isn't a JWT) */
export function expiresAt(jwt: string): number | null {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const exp = JSON.parse(atob(part)).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** when to renew an access token: a minute before it expires, but not within 30 s, and at least every 6 h */
export function renewIn(jwt: string, now = Date.now()): number {
  const exp = expiresAt(jwt);
  if (exp === null) return 15 * 60_000;
  return Math.min(6 * 3600_000, Math.max(30_000, exp - now - 60_000));
}

/** the backend's answer for a new Google or Apple account it was given no name for */
export const needsNames = (e: unknown) =>
  e instanceof BackendError && e.status === 422 && /first name and last name are required/i.test(e.detail);
