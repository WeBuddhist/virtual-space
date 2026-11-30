import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, OAuthProvider, browserPopupRedirectResolver, inMemoryPersistence, initializeAuth,
  signInWithPopup, signOut, type AuthProvider,
} from 'firebase/auth';
import { splitName } from './backend';
import { FIREBASE_CONFIG } from './firebase-config';

// Google and Apple, through Firebase, as on webuddhist.com. Firebase only proves who someone
// is: its ID token is traded with the WeBuddhist backend for the backend's own tokens
// (src/session.ts), and those are the session. So the Firebase user is kept in memory only
// and let go once the trade is done. This module (and the SDK) is fetched when the sign-in
// sheet opens.

export type Provider = 'google' | 'apple';

if (!FIREBASE_CONFIG) throw new Error('Firebase is not configured');
const auth = initializeAuth(initializeApp(FIREBASE_CONFIG), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

function providerFor(p: Provider): AuthProvider {
  if (p === 'google') {
    const google = new GoogleAuthProvider();
    google.setCustomParameters({ prompt: 'select_account' });
    return google;
  }
  const apple = new OAuthProvider('apple.com');
  apple.addScope('email');
  apple.addScope('name');
  return apple;
}

/** opens the provider's window, so call it straight from a click: nothing may be awaited first */
export async function prove(p: Provider) {
  const { user } = await signInWithPopup(auth, providerFor(p));
  return { token: await user.getIdToken(), names: splitName(user.displayName) };
}

/** the same person's token again (renewed if it ran out), or null once they were let go */
export async function again() {
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

export async function forget() {
  try { await signOut(auth); } catch { /* kept in memory only: nothing is left behind */ }
}
