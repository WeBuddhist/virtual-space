// What the temple asks of the WeBuddhist backend (the API behind webuddhist.com), shared by
// the client (src/session.ts, src/events.ts) and the Worker, which passes exactly these through
// at /api and nothing else. Signing in works as on webuddhist.com: Firebase proves who someone
// is, the backend gives out its own access and refresh tokens, and those are the session.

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
  // what is on: the public events the notice board at each temple shows (src/events.ts)
  'GET /api/v1/events',
] as const;

export type ApiRoute = (typeof API_ROUTES)[number];

const ROUTES: ReadonlySet<string> = new Set(API_ROUTES);

/** whether the Worker passes this request on to the backend */
export const isApiRoute = (method: string, path: string) => ROUTES.has(`${method.toUpperCase()} ${path}`);

/**
 * Answers the same for everyone, which the Worker keeps this many seconds and hands to every
 * visitor who asks without signing in: a temple full of visitors asks the backend once a
 * minute, not once each. Anything asked with a sign-in is never kept.
 */
export const SHARED_SECONDS: Partial<Record<ApiRoute, number>> = {
  'GET /api/v1/events': 60,
};

/** how long the Worker may keep this answer for everyone (0: not at all) */
export function sharedSeconds(method: string, path: string, signedIn: boolean): number {
  if (signedIn) return 0;
  return SHARED_SECONDS[`${method.toUpperCase()} ${path}` as ApiRoute] ?? 0;
}

/** the longest name shown over a visitor, in characters */
export const NAME_MAX = 40;

/**
 * The name shown over a signed-in visitor, from the backend's /users/info: the display name
 * the account chose, else first and last name. Control and formatting characters go, runs of
 * space become one, and it is cut to NAME_MAX characters; null when nothing is left.
 */
export function displayName(u: { display_name?: string | null; firstname?: string | null; lastname?: string | null }): string | null {
  const raw = u.display_name?.trim() || `${u.firstname ?? ''} ${u.lastname ?? ''}`;
  const clean = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, NAME_MAX).join('') || null;
}
