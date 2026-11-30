// What the temple asks of the WeBuddhist backend (the API behind webuddhist.com), shared by
// the client (src/session.ts) and the Worker, which passes exactly these through at /api and
// nothing else. Signing in works as on webuddhist.com: Firebase proves who someone is, the
// backend gives out its own access and refresh tokens, and those are the session.

export const API_ROUTES = [
  // an email and password, or a new account with them
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/register',
  // Google or Apple: a Firebase ID token traded for the backend's tokens
  'POST /api/v1/auth/firebase/exchange',
  // a new access token from the refresh token kept on the device
  'POST /api/v1/auth/refresh-token',
  // a link to set a new password (it opens on webuddhist.com)
  'POST /api/v1/auth/request-reset-password',
  // who is signed in: name, photo, email
  'GET /api/v1/users/info',
] as const;

const ROUTES: ReadonlySet<string> = new Set(API_ROUTES);

/** whether the Worker passes this request on to the backend */
export const isApiRoute = (method: string, path: string) => ROUTES.has(`${method.toUpperCase()} ${path}`);
