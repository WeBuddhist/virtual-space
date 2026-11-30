import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, browserLocalPersistence, browserPopupRedirectResolver, createUserWithEmailAndPassword,
  indexedDBLocalPersistence, initializeAuth, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut as fbSignOut, type User,
} from 'firebase/auth';
import { FIREBASE_CONFIG } from './firebase-config';

// Firebase Authentication. This module (and the Firebase SDK with it) is only fetched when a
// visitor opens the sign-in sheet or was signed in before; src/account.ts decides.
//
// The session is kept on this device: Firebase stores the refresh token in IndexedDB (in
// localStorage where IndexedDB is unavailable) and renews the hour-long ID token as it
// expires, so a visitor who signed in once is still signed in next time, and idToken()
// always returns a current token.

if (!FIREBASE_CONFIG) throw new Error('Firebase is not configured');
const auth = initializeAuth(initializeApp(FIREBASE_CONFIG), {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});

export interface Person { uid: string; name: string | null; email: string | null; photo: string | null }
const personOf = (u: User): Person => ({ uid: u.uid, name: u.displayName, email: u.email, photo: u.photoURL });

/** called once the saved session (if any) is restored, then on every sign-in and sign-out */
export function watch(fn: (p: Person | null) => void) {
  return onAuthStateChanged(auth, (u) => fn(u && personOf(u)));
}

/** the signed-in visitor's Firebase ID token, renewed when it is near expiry; null when signed out */
export async function idToken(forceRefresh = false): Promise<string | null> {
  await auth.authStateReady();
  return auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null;
}

const google = new GoogleAuthProvider();
google.setCustomParameters({ prompt: 'select_account' });

/** must be called straight from a click, or the browser blocks the pop-up */
export const withGoogle = () => signInWithPopup(auth, google).then((c) => personOf(c.user));
export const withEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password).then((c) => personOf(c.user));
export const createWithEmail = (email: string, password: string) =>
  createUserWithEmailAndPassword(auth, email, password).then((c) => personOf(c.user));
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const signOut = () => fbSignOut(auth);
