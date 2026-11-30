import type { Person } from './auth';
import { FIREBASE_CONFIG } from './firebase-config';
import { onLangChange, t, type Key } from './i18n';

// Signing in, which is optional: the temple is the same without it. Sign-in is Firebase
// Authentication (Google, or an email and password), offered at the top of Settings.
//
// A visitor who signed in stays signed in on this device: Firebase keeps the session and
// renews its token (src/auth.ts). The Firebase SDK is fetched only for visitors who open the
// sign-in sheet or were signed in last time (a mark in localStorage says so), so everyone
// else never downloads it.
//
// Anything that needs to know who is here, now or later, uses `account`:
//   account.person               the signed-in visitor, or null
//   await account.token()        a current Firebase ID token (`Authorization: Bearer …`), or null
//   account.onChange(fn)         on every sign-in and sign-out

type Sdk = typeof import('./auth');

const MARK = 'webuddhist.signedIn';
const marked = () => { try { return localStorage.getItem(MARK) === '1'; } catch { return false; } };
const mark = (on: boolean) => {
  try { if (on) localStorage.setItem(MARK, '1'); else localStorage.removeItem(MARK); } catch { /* storage unavailable */ }
};

let sdk: Sdk | null = null;
let loading: Promise<Sdk> | null = null;
let person: Person | null = null;
/** false until Firebase has said whether this device's saved session is still good */
let ready = !FIREBASE_CONFIG || !marked();
const listeners = new Set<(p: Person | null) => void>();
const changed = () => listeners.forEach((fn) => fn(person));

function load(): Promise<Sdk> {
  loading ??= import('./auth').then((m) => {
    sdk = m;
    m.watch((p) => {
      person = p;
      ready = true;
      mark(!!p);
      changed();
    });
    return m;
  }, (e) => {
    loading = null; // offline, say: the next attempt fetches it again
    throw e;
  });
  return loading;
}

export const account = {
  /** whether this build can sign in at all (a Firebase project is configured) */
  available: !!FIREBASE_CONFIG,
  get person() { return person; },
  get ready() { return ready; },
  /** the signed-in visitor's Firebase ID token, renewed as it expires; null when signed out */
  async token(): Promise<string | null> {
    if (!FIREBASE_CONFIG || (ready && !person)) return null;
    return (await load()).idToken();
  },
  onChange(fn: (p: Person | null) => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

// someone signed in last time is signed in again as the temple opens
if (!ready) load().catch(() => { ready = true; changed(); });

const ERRORS: Record<string, Key | null> = {
  'auth/invalid-credential': 'authWrong',
  'auth/invalid-login-credentials': 'authWrong',
  'auth/wrong-password': 'authWrong',
  'auth/user-not-found': 'authWrong',
  'auth/invalid-email': 'authBadEmail',
  'auth/missing-email': 'authNeedEmail',
  'auth/missing-password': 'authNeedPassword',
  'auth/email-already-in-use': 'authInUse',
  'auth/weak-password': 'authWeak',
  'auth/too-many-requests': 'authTooMany',
  'auth/network-request-failed': 'authNetwork',
  'auth/popup-blocked': 'authPopup',
  'auth/operation-not-allowed': 'authOff',
  'auth/admin-restricted-operation': 'authOff',
  'auth/unauthorized-domain': 'authOff',
  // the visitor closed the Google window: nothing to say
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/user-cancelled': null,
};
function errorKey(e: unknown): Key | null {
  const code = (e as { code?: string } | null)?.code ?? '';
  if (code in ERRORS) return ERRORS[code];
  console.warn('sign-in failed', e);
  return 'authFailed';
}

const initial = (s: string) => ([...s.trim()][0] ?? '?').toUpperCase();

export interface AccountUiOptions {
  /** the Settings sheet, which holds the account row and closes when the sign-in sheet opens */
  settings: HTMLDialogElement;
  toast(msg: string): void;
}

/** the account row in Settings and the sign-in sheet */
export function accountUi(o: AccountUiOptions) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  $('account-section').hidden = !account.available;
  if (!account.available) return;

  const signInRow = $<HTMLButtonElement>('btn-signin');
  const meRow = $('account-me');
  const dlg = $<HTMLDialogElement>('dlg-signin');
  const form = $<HTMLFormElement>('signin-form');
  const email = $<HTMLInputElement>('signin-email');
  const password = $<HTMLInputElement>('signin-password');
  const submit = $<HTMLButtonElement>('signin-submit');
  const google = $<HTMLButtonElement>('signin-google');
  const modeBtn = $<HTMLButtonElement>('signin-mode');
  const resetBtn = $<HTMLButtonElement>('signin-reset');
  const msg = $('signin-msg');
  let creating = false;
  let busy = false;
  let said: { key: Key; ok: boolean; vars?: Record<string, string> } | null = null;

  function renderRow() {
    const p = account.person;
    signInRow.hidden = !!p;
    // while a saved session is being restored, signing in again makes no sense
    signInRow.disabled = !account.ready;
    meRow.hidden = !p;
    if (!p) return;
    const name = p.name || p.email || t('signedIn');
    $('account-name').textContent = name;
    $('account-email').textContent = p.name && p.email ? p.email : '';
    const pic = $('account-pic');
    pic.textContent = initial(name);
    if (p.photo) {
      const img = new Image();
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => pic.replaceChildren(img);
      img.src = p.photo;
    }
  }

  function renderForm() {
    $('signin-title').textContent = t(creating ? 'createAccount' : 'signIn');
    submit.textContent = t(creating ? 'createAccount' : 'signIn');
    modeBtn.textContent = t(creating ? 'haveAccount' : 'newHere');
    resetBtn.hidden = creating;
    password.autocomplete = creating ? 'new-password' : 'current-password';
    msg.hidden = !said;
    msg.classList.toggle('ok', !!said?.ok);
    if (said) msg.textContent = t(said.key, said.vars);
  }
  function say(key: Key | null, ok = false, vars?: Record<string, string>) {
    said = key ? { key, ok, vars } : null;
    renderForm();
  }
  const need = (key: Key, input: HTMLInputElement) => { say(key); input.focus(); };
  function setBusy(on: boolean) {
    busy = on;
    for (const b of [submit, google, modeBtn, resetBtn]) b.disabled = on;
    form.setAttribute('aria-busy', String(on));
  }

  async function finish(signingIn: Promise<Person>) {
    setBusy(true);
    try {
      const p = await signingIn;
      dlg.close();
      form.reset();
      o.toast(t('signedInAs', { name: p.name || p.email || '' }));
    } catch (e) {
      say(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  signInRow.addEventListener('click', () => {
    o.settings.close();
    creating = false;
    say(null);
    dlg.showModal();
    // fetch the SDK while they choose, so the Google window can open straight from the click
    load().catch(() => say('authNetwork'));
  });

  google.addEventListener('click', () => {
    if (busy) return;
    say(null);
    // the browser only allows the window from within the click, so call it now if the SDK is here
    finish(sdk ? sdk.withGoogle() : load().then((m) => m.withGoogle()));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const em = email.value.trim();
    const pw = password.value;
    if (!em) return need('authNeedEmail', email);
    if (!pw) return need('authNeedPassword', password);
    if (creating && pw.length < 6) return need('authWeak', password);
    say(null);
    finish(load().then((m) => (creating ? m.createWithEmail(em, pw) : m.withEmail(em, pw))));
  });

  modeBtn.addEventListener('click', () => {
    creating = !creating;
    say(null);
  });

  resetBtn.addEventListener('click', async () => {
    if (busy) return;
    const em = email.value.trim();
    if (!em) return need('authNeedEmail', email);
    setBusy(true);
    try {
      await (await load()).resetPassword(em);
      say('resetSent', true, { email: em });
    } catch (e) {
      say(errorKey(e));
    } finally {
      setBusy(false);
    }
  });

  $('btn-signout').addEventListener('click', async () => {
    try {
      await (await load()).signOut();
      o.toast(t('signedOut'));
    } catch (e) {
      console.warn('sign-out failed', e);
      o.toast(t('authFailed'));
    }
  });

  // a tap outside the sheet closes it (not one on its own padding, which is easy to hit while typing)
  dlg.addEventListener('click', (e) => {
    const r = dlg.getBoundingClientRect();
    if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
  });

  account.onChange(renderRow);
  onLangChange(() => { renderRow(); renderForm(); });
  renderRow();
  renderForm();
}
