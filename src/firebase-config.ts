// webuddhist.com's Firebase project, which Google and Apple sign-in go through (the backend
// only accepts its tokens), read from the build's environment: `.env.local` in development,
// the build's variables in production (see `.env.example`). A web app's Firebase config is
// public by design, so it may also live in a committed `.env`. With none, only email
// sign-in is offered.

const env = import.meta.env;

export const FIREBASE_CONFIG = env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN && env.VITE_FIREBASE_PROJECT_ID
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : null;
