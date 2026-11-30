import { BackendError, api, expiresAt, needsNames, renewIn, type Names } from './backend';
import { FIREBASE_CONFIG } from './firebase-config';
import type { Provider } from './firebase';

// The signed-in visitor, as on webuddhist.com: one WeBuddhist account, whichever way in.
//
// - An email and password go straight to the backend (/auth/login, /auth/register).
// - Google or Apple go through Firebase, whose ID token the backend trades for its own
//   tokens (/auth/firebase/exchange); Firebase is then let go.
//
// Either way the backend's tokens are the session. The refresh token (and who it belongs to)
// is kept in localStorage, so a visitor signs in once on a device; the access token it buys
// (/auth/refresh-token) lives in memory and is renewed before it expires. A refresh token the
// backend turns down (they last 30 days) signs the visitor out.
//
// Anything that needs to know who is here, now or later, uses `session`:
//   session.person            who is signed in, or null
//   await session.token()     a current access token (`Authorization: Bearer …`), or null
//   session.api(method, path) a backend call as the signed-in visitor (its path in shared/api.ts)
//   session.onChange(fn)      on every sign-in and sign-out

export interface Person { name: string; email: string | null; photo: string | null }
interface SignedIn {
  user: { name?: string | null; avatar_url?: string | null };
  auth: { access_token: string; refresh_token: string };
  email?: string | null;
}
interface UserInfo { firstname: string; lastname: string; display_name?: string | null; email?: string | null; avatar_url?: string | null }

const REFRESH = 'webuddhist.refreshToken';
const PERSON = 'webuddhist.person';
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};
const keptPerson = (): Person => {
  try {
    const p = JSON.parse(store.get(PERSON) ?? 'null');
    if (p && typeof p.name === 'string') return { name: p.name, email: p.email ?? null, photo: p.photo ?? null };
  } catch { /* malformed */ }
  return { name: '', email: null, photo: null };
};

let refreshToken = store.get(REFRESH);
let person: Person | null = refreshToken ? keptPerson() : null;
let access: string | null = null;
let renewal = 0;
let renewing: Promise<string | null> | null = null;
/** false until a session kept on this device has been renewed (or found to be over) */
let ready = !refreshToken;
const listeners = new Set<(p: Person | null) => void>();
const changed = () => listeners.forEach((fn) => fn(person));

function keep(p: Person) {
  person = p;
  store.set(PERSON, JSON.stringify(p));
}

function begin(r: SignedIn, email: string | null): Person {
  access = r.auth.access_token;
  refreshToken = r.auth.refresh_token;
  keep({ name: r.user.name?.trim() ?? '', email: r.email ?? email, photo: r.user.avatar_url || null });
  store.set(REFRESH, refreshToken);
  ready = true;
  schedule();
  changed();
  return person!;
}

function end() {
  clearTimeout(renewal);
  access = refreshToken = person = null;
  store.del(REFRESH);
  store.del(PERSON);
  ready = true;
  changed();
}

function schedule() {
  clearTimeout(renewal);
  if (access) renewal = window.setTimeout(() => void renew(), renewIn(access));
}

async function renewNow(): Promise<string | null> {
  const token = refreshToken;
  if (!token) return null;
  try {
    const r = await api<{ access_token: string }>('POST', '/auth/refresh-token', { body: { token } });
    if (token !== refreshToken) return access; // signed out, or in again, meanwhile
    access = r.access_token;
    schedule();
    return access;
  } catch (e) {
    if (token !== refreshToken) return access;
    // turned down (expired, or revoked): the session is over
    if (e instanceof BackendError && [400, 401, 403, 422].includes(e.status)) {
      end();
      return null;
    }
    // offline, or the backend is busy: still signed in; try again shortly
    clearTimeout(renewal);
    renewal = window.setTimeout(() => void renew(), 30_000);
    return null;
  }
}
/** one renewal at a time, however many ask */
function renew() {
  renewing ??= renewNow().finally(() => { renewing = null; });
  return renewing;
}

async function token(): Promise<string | null> {
  if (!refreshToken) return null;
  if (access && (expiresAt(access) ?? Infinity) - Date.now() > 30_000) return access;
  return renew();
}

/** a backend call as the signed-in visitor; an access token turned down is renewed once and tried again */
async function authorized<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const first = await token();
  if (!first) throw new BackendError(401, 'Not signed in');
  try {
    return await api<T>(method, path, { body, token: first });
  } catch (e) {
    if (!(e instanceof BackendError) || e.status !== 401) throw e;
    const again = await renew();
    if (!again) throw e;
    return api<T>(method, path, { body, token: again });
  }
}

/** the name, photo and email the backend has now (they may have changed on webuddhist.com) */
async function lookUp() {
  try {
    const u = await authorized<UserInfo>('GET', '/users/info');
    if (!person) return;
    keep({
      name: u.display_name?.trim() || `${u.firstname ?? ''} ${u.lastname ?? ''}`.trim() || person.name,
      email: u.email ?? person.email,
      photo: u.avatar_url || null,
    });
    changed();
  } catch { /* the name kept on the device stays */ }
}

// ---- Firebase, for Google and Apple: fetched when the sign-in sheet opens -------------
type Firebase = typeof import('./firebase');
let fb: Firebase | null = null;
let fbLoading: Promise<Firebase> | null = null;
function loadFirebase(): Promise<Firebase> {
  fbLoading ??= import('./firebase').then((m) => (fb = m), (e) => {
    fbLoading = null; // offline, say: the next attempt fetches it again
    throw e;
  });
  return fbLoading;
}

async function exchange(firebaseToken: string, names: Names): Promise<Person> {
  try {
    const r = await api<SignedIn>('POST', '/auth/firebase/exchange', { body: { firebase_token: firebaseToken, ...names } });
    void fb?.forget();
    return begin(r, r.email ?? null);
  } catch (e) {
    // a new account with no name: Firebase's word is kept until withNames() sends one
    if (!needsNames(e)) void fb?.forget();
    throw e;
  }
}

export const session = {
  get person() { return person; },
  get ready() { return ready; },
  /** whether Google and Apple are offered (this build has the Firebase project's config) */
  providers: !!FIREBASE_CONFIG,
  token,
  api: authorized,
  onChange(fn: (p: Person | null) => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  async withEmail(email: string, password: string) {
    return begin(await api<SignedIn>('POST', '/auth/login', { body: { email, password } }), email);
  },
  async register(firstname: string, lastname: string, email: string, password: string) {
    return begin(await api<SignedIn>('POST', '/auth/register', { body: { firstname, lastname, email, password } }), email);
  },
  /** opens Google's or Apple's window, so call it straight from a click */
  withProvider(p: Provider): Promise<Person> {
    const proof = fb ? fb.prove(p) : loadFirebase().then((m) => m.prove(p));
    return proof.then((x) => exchange(x.token, x.names));
  },
  /** the name a new Google or Apple account needs (after needsNames) */
  async withNames(first_name: string, last_name: string) {
    const t = await fb?.again();
    if (!t) throw new BackendError(401, 'Firebase session ended');
    return exchange(t, { first_name, last_name });
  },
  cancelNames: () => void fb?.forget(),
  async resetPassword(email: string) {
    await api('POST', '/auth/request-reset-password', { body: { email } });
  },
  /** the backend keeps no session to end: forgetting its tokens here is signing out */
  signOut: end,
  /** fetch the Firebase SDK ahead of a click on Google or Apple */
  preload: () => (FIREBASE_CONFIG ? loadFirebase().then(() => undefined) : Promise.resolve()),
};

// someone signed in last time is signed in again as the temple opens
if (refreshToken) {
  void renew().then((t) => {
    ready = true;
    changed();
    if (t) void lookUp();
  });
}

// signing in or out in another tab of the temple does so here too
addEventListener('storage', (e) => {
  if (e.key !== REFRESH && e.key !== null) return;
  const now = store.get(REFRESH);
  if (now === refreshToken) return;
  clearTimeout(renewal);
  access = null;
  refreshToken = now;
  person = now ? keptPerson() : null;
  changed();
  if (now) void renew();
});
