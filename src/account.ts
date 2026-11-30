import { BackendError, needsNames } from './backend';
import type { Provider } from './firebase';
import { onLangChange, t, type Key } from './i18n';
import { session, type Person } from './session';

// The account row at the top of Settings and the sign-in sheet. Signing in is optional (the
// temple is the same without it) and works as on webuddhist.com, with the same WeBuddhist
// account: Google or Apple, or an email and password; a new account can be made here, and a
// forgotten password reset (the link opens on webuddhist.com). The session is src/session.ts.

type Mode = 'signin' | 'create' | 'names';
type Via = 'email' | 'create' | 'provider' | 'reset';

const FIREBASE_ERRORS: Record<string, Key | null> = {
  'auth/popup-blocked': 'authPopup',
  'auth/network-request-failed': 'authNetwork',
  'auth/too-many-requests': 'authTooMany',
  'auth/operation-not-allowed': 'authOff',
  'auth/admin-restricted-operation': 'authOff',
  'auth/unauthorized-domain': 'authOff',
  'auth/account-exists-with-different-credential': 'authOtherWay',
  // the visitor closed the window: nothing to say
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/user-cancelled': null,
};

/** what to tell the visitor about a failed attempt, or null for nothing */
function errorKey(e: unknown, via: Via): Key | null {
  if (e instanceof BackendError) {
    if (e.status === 0) return 'authNetwork';
    if (e.status === 429) return 'authTooMany';
    if (e.status >= 500) return 'authUnavailable';
    if (via === 'email' && e.status === 401) return 'authWrong';
    // the backend's answer for an email no account uses, at login and at a reset
    if ((via === 'email' || via === 'reset') && e.status === 404) return 'authNoAccount';
    // a reset for an account that signs in with Google or Apple, so has no password
    if (/registration source mismatch/i.test(e.detail)) return 'authOtherWay';
    if (via === 'create' && /already exists/i.test(e.detail)) return 'authInUse';
    if (/between 8 and 20/i.test(e.detail)) return 'authPasswordRule';
    if (via === 'provider' && e.status === 403) return 'authUnverified';
    console.warn('sign-in failed', e.status, e.detail);
    return 'authFailed';
  }
  const code = (e as { code?: string } | null)?.code ?? '';
  if (code in FIREBASE_ERRORS) return FIREBASE_ERRORS[code];
  console.warn('sign-in failed', e);
  return 'authFailed';
}

const initial = (s: string) => ([...s.trim()][0] ?? '?').toUpperCase();
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export interface AccountUiOptions {
  /** the Settings sheet, which holds the account row and closes when the sign-in sheet opens */
  settings: HTMLDialogElement;
  toast(msg: string): void;
}

export function accountUi(o: AccountUiOptions) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const signInRow = $<HTMLButtonElement>('btn-signin');
  const meRow = $('account-me');
  const dlg = $<HTMLDialogElement>('dlg-signin');
  const form = $<HTMLFormElement>('signin-form');
  const first = $<HTMLInputElement>('signin-first');
  const last = $<HTMLInputElement>('signin-last');
  const email = $<HTMLInputElement>('signin-email');
  const password = $<HTMLInputElement>('signin-password');
  const submit = $<HTMLButtonElement>('signin-submit');
  const providers = [...dlg.querySelectorAll<HTMLButtonElement>('[data-provider]')];
  const modeBtn = $<HTMLButtonElement>('signin-mode');
  const resetBtn = $<HTMLButtonElement>('signin-reset');
  const msg = $('signin-msg');
  let mode: Mode = 'signin';
  let busy = false;
  let said: { key: Key; ok: boolean; vars?: Record<string, string> } | null = null;

  function renderRow() {
    const p = session.person;
    signInRow.hidden = !!p;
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
    const titles: Record<Mode, Key> = { signin: 'signIn', create: 'createAccount', names: 'namesTitle' };
    $('signin-title').textContent = t(titles[mode]);
    $('signin-sub').textContent = t(mode === 'names' ? 'namesSub' : 'signInSub');
    submit.textContent = t(mode === 'signin' ? 'signIn' : mode === 'create' ? 'createAccount' : 'continue');
    modeBtn.textContent = t(mode === 'signin' ? 'newHere' : mode === 'create' ? 'haveAccount' : 'back');
    $('signin-providers').hidden = mode === 'names' || !session.providers;
    $('signin-names').hidden = mode === 'signin';
    $('signin-creds').hidden = mode === 'names';
    resetBtn.hidden = mode !== 'signin';
    password.autocomplete = mode === 'create' ? 'new-password' : 'current-password';
    msg.hidden = !said;
    msg.classList.toggle('ok', !!said?.ok);
    if (said) msg.textContent = t(said.key, said.vars);
  }
  function say(key: Key | null, ok = false, vars?: Record<string, string>) {
    said = key ? { key, ok, vars } : null;
    renderForm();
  }
  const need = (key: Key, input: HTMLInputElement) => { say(key); input.focus(); };
  function setMode(next: Mode) {
    mode = next;
    say(null);
  }
  function setBusy(on: boolean) {
    busy = on;
    for (const b of [submit, modeBtn, resetBtn, ...providers]) b.disabled = on;
    form.setAttribute('aria-busy', String(on));
  }

  async function finish(signingIn: Promise<Person>, via: Via) {
    setBusy(true);
    try {
      const p = await signingIn;
      dlg.close();
      form.reset();
      mode = 'signin';
      o.toast(t('signedInAs', { name: p.name || p.email || '' }));
    } catch (e) {
      // a new Google or Apple account the provider gave no name for: ask for one
      if (needsNames(e)) {
        setMode('names');
        first.focus();
        return;
      }
      say(errorKey(e, via));
    } finally {
      setBusy(false);
    }
  }

  signInRow.addEventListener('click', () => {
    o.settings.close();
    setMode('signin');
    dlg.showModal();
    // fetch Firebase while they choose, so Google's or Apple's window opens straight from the click
    session.preload().catch(() => { /* said if they press Google or Apple */ });
  });

  for (const b of providers) b.addEventListener('click', () => {
    if (busy) return;
    say(null);
    finish(session.withProvider(b.dataset.provider as Provider), 'provider');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const f = first.value.trim();
    const l = last.value.trim();
    const em = email.value.trim();
    const pw = password.value;
    if (mode !== 'signin' && !f) return need('authNeedName', first);
    if (mode !== 'signin' && !l) return need('authNeedName', last);
    say(null);
    if (mode === 'names') return void finish(session.withNames(f, l), 'provider');
    if (!em) return need('authNeedEmail', email);
    if (!looksLikeEmail(em)) return need('authBadEmail', email);
    if (!pw) return need('authNeedPassword', password);
    if (mode === 'create' && (pw.length < 8 || pw.length > 20)) return need('authPasswordRule', password);
    if (mode === 'create') finish(session.register(f, l, em, pw), 'create');
    else finish(session.withEmail(em, pw), 'email');
  });

  modeBtn.addEventListener('click', () => {
    if (mode === 'names') session.cancelNames();
    setMode(mode === 'signin' ? 'create' : 'signin');
  });

  resetBtn.addEventListener('click', async () => {
    if (busy) return;
    const em = email.value.trim();
    if (!em) return need('authNeedEmail', email);
    if (!looksLikeEmail(em)) return need('authBadEmail', email);
    setBusy(true);
    try {
      await session.resetPassword(em);
      say('resetSent', true, { email: em });
    } catch (e) {
      say(errorKey(e, 'reset'));
    } finally {
      setBusy(false);
    }
  });

  $('btn-signout').addEventListener('click', () => {
    session.signOut();
    o.toast(t('signedOut'));
  });

  dlg.addEventListener('close', () => {
    // closing half-way through naming a new account lets Firebase's word go
    if (mode === 'names') session.cancelNames();
  });
  // a tap outside the sheet closes it (not one on its own padding, which is easy to hit while typing)
  dlg.addEventListener('click', (e) => {
    const r = dlg.getBoundingClientRect();
    if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
  });

  session.onChange(renderRow);
  onLangChange(() => { renderRow(); renderForm(); });
  renderRow();
  renderForm();
}
