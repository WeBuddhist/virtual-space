import { describe, expect, it } from 'vitest';
import { earlierUrl, isEarlier } from '../src/rooms/sites/bodhgaya/which';

describe('which Bodh Gaya a visitor gets', () => {
  it('is the real-size temple, also from the link it was tried out with', () => {
    for (const site of [null, '', 'blender']) for (const lost of [0, 1]) expect(isEarlier(site, lost), `${site} ${lost}`).toBe(false);
  });
  it('is the earlier one when asked for, or once a device has lost its graphics twice', () => {
    for (const site of ['before', 'kimi', 'hand']) expect(isEarlier(site, 0), site).toBe(true);
    for (const site of [null, 'blender']) expect(isEarlier(site, 2), `${site}`).toBe(true);
  });
  it('falls back to the earlier one in a room of its own, keeping the rest of the address', () => {
    const url = earlierUrl('https://example.org/?site=blender&room=bodhgaya-03&time=9:00');
    expect(isEarlier(url.searchParams.get('site'), 0)).toBe(true);
    expect(url.searchParams.has('room')).toBe(false);
    expect(url.searchParams.get('time')).toBe('9:00');
  });
});
