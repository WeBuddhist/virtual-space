import { describe, expect, it } from 'vitest';
import { NAME_MAX, displayName, isApiRoute } from '../shared/api';
import { BackendError, expiresAt, needsNames, renewIn, splitName } from '../src/backend';

// Signing in as on webuddhist.com (src/session.ts): what the Worker passes on to the
// WeBuddhist backend, and the small rules the session keeps.

const jwt = (payload: object) => `x.${btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.y`;

describe('isApiRoute', () => {
  it('passes the sign-in calls the temple makes', () => {
    expect(isApiRoute('POST', '/api/v1/auth/login')).toBe(true);
    expect(isApiRoute('post', '/api/v1/auth/firebase/exchange')).toBe(true);
    expect(isApiRoute('POST', '/api/v1/auth/refresh-token')).toBe(true);
    expect(isApiRoute('GET', '/api/v1/users/info')).toBe(true);
  });
  it('passes nothing else: other paths, other methods, look-alikes', () => {
    expect(isApiRoute('GET', '/api/v1/auth/login')).toBe(false);
    expect(isApiRoute('DELETE', '/api/v1/users/info')).toBe(false);
    expect(isApiRoute('POST', '/api/v1/auth/reset-password')).toBe(false);
    expect(isApiRoute('POST', '/api/v1/auth/login/')).toBe(false);
    expect(isApiRoute('GET', '/api/v2/users/info')).toBe(false);
  });
});

describe('splitName', () => {
  it('splits at the first space, as webuddhist.com does', () => {
    expect(splitName('Tenzin Dolma Lhamo')).toEqual({ first_name: 'Tenzin', last_name: 'Dolma Lhamo' });
    expect(splitName('  Pema  ')).toEqual({ first_name: 'Pema' });
    expect(splitName(null)).toEqual({});
    expect(splitName('')).toEqual({});
  });
});

describe('access token timing', () => {
  const now = Date.UTC(2026, 10, 30, 12);
  it('reads when a token expires', () => {
    expect(expiresAt(jwt({ exp: now / 1000 }))).toBe(now);
    expect(expiresAt(jwt({ sub: 'x' }))).toBeNull();
    expect(expiresAt('not a token')).toBeNull();
  });
  it('renews a minute early, not within 30 s, and at least every 6 h', () => {
    expect(renewIn(jwt({ exp: now / 1000 + 3600 }), now)).toBe(3600_000 - 60_000);
    expect(renewIn(jwt({ exp: now / 1000 + 10 }), now)).toBe(30_000);
    expect(renewIn(jwt({ exp: now / 1000 + 365 * 86400 }), now)).toBe(6 * 3600_000);
    expect(renewIn('opaque', now)).toBe(15 * 60_000);
  });
});

describe('needsNames', () => {
  it('knows the backend asking a new account for a name', () => {
    expect(needsNames(new BackendError(422, 'First name and last name are required for a new profile'))).toBe(true);
    expect(needsNames(new BackendError(422, 'value is not a valid email'))).toBe(false);
    expect(needsNames(new BackendError(401, 'First name and last name are required for a new profile'))).toBe(false);
    expect(needsNames(new Error('x'))).toBe(false);
  });
});

describe('displayName', () => {
  it('takes the chosen display name, else first and last name', () => {
    expect(displayName({ display_name: 'Ani Pema', firstname: 'Pema', lastname: 'Dolma' })).toBe('Ani Pema');
    expect(displayName({ display_name: '  ', firstname: 'Pema', lastname: 'Dolma' })).toBe('Pema Dolma');
    expect(displayName({ firstname: 'Pema', lastname: null })).toBe('Pema');
    expect(displayName({ firstname: 'བསྟན་འཛིན་', lastname: 'ཀུན་བཟང་' })).toBe('བསྟན་འཛིན་ ཀུན་བཟང་');
  });
  it('is null when there is no name', () => {
    expect(displayName({})).toBeNull();
    expect(displayName({ firstname: ' ', lastname: '' })).toBeNull();
  });
  it('drops control and formatting characters, folds spaces, and cuts long names', () => {
    const zw = String.fromCharCode(0x200b), rtl = String.fromCharCode(0x202e);
    expect(displayName({ display_name: `Pe${zw}ma\n  \tLocal${rtl}` })).toBe('Pema Local');
    const long = displayName({ display_name: '😀'.repeat(60) })!;
    expect([...long]).toHaveLength(NAME_MAX);
  });
});
