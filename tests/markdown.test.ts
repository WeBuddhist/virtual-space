import { describe, expect, it } from 'vitest';
import { inline, markdown } from '../src/kit/markdown';

describe('event descriptions in Markdown', () => {
  it('reads a schedule as webuddhist.com writes one', () => {
    const md = '**December 3–11, 2026 · IST**\n\n- **07:00 – 09:00 AM** — Chanting\n- **11:00 AM** — Lunch\n\nHeld at the **Mahabodhi Temple**.';
    expect(markdown(md)).toEqual([
      { t: 'p', children: [{ t: 'b', children: [{ t: 'text', text: 'December 3–11, 2026 · IST' }] }] },
      { t: 'ul', items: [
        [{ t: 'b', children: [{ t: 'text', text: '07:00 – 09:00 AM' }] }, { t: 'text', text: ' — Chanting' }],
        [{ t: 'b', children: [{ t: 'text', text: '11:00 AM' }] }, { t: 'text', text: ' — Lunch' }],
      ] },
      { t: 'p', children: [{ t: 'text', text: 'Held at the ' }, { t: 'b', children: [{ t: 'text', text: 'Mahabodhi Temple' }] }, { t: 'text', text: '.' }] },
    ]);
  });
  it('keeps the line breaks typed within a paragraph', () => {
    expect(markdown('one\ntwo')).toEqual([{ t: 'p', children: [{ t: 'text', text: 'one' }, { t: 'br' }, { t: 'text', text: 'two' }] }]);
  });
  it('reads headings and numbered lists', () => {
    expect(markdown('## Schedule\n1. Arrive\n2) Chant')).toEqual([
      { t: 'h', children: [{ t: 'text', text: 'Schedule' }] },
      { t: 'ol', items: [[{ t: 'text', text: 'Arrive' }], [{ t: 'text', text: 'Chant' }]] },
    ]);
  });
  it('links only to web addresses', () => {
    expect(inline('[site](https://webuddhist.com/a) and [bad](javascript:alert(1))')).toEqual([
      { t: 'a', href: 'https://webuddhist.com/a', text: 'site' },
      // a link to anywhere else is left as its words
      { t: 'text', text: ' and bad)' },
    ]);
    expect(inline('see https://example.org/x.')).toEqual([
      { t: 'text', text: 'see ' }, { t: 'a', href: 'https://example.org/x', text: 'https://example.org/x' }, { t: 'text', text: '.' },
    ]);
  });
  it('reads italics, but not underscores inside words or lone stars', () => {
    expect(inline('*calm* and _still_')).toEqual([
      { t: 'i', children: [{ t: 'text', text: 'calm' }] }, { t: 'text', text: ' and ' }, { t: 'i', children: [{ t: 'text', text: 'still' }] },
    ]);
    expect(inline('snake_case_name and 2 * 3 * 4')).toEqual([{ t: 'text', text: 'snake_case_name and 2 * 3 * 4' }]);
  });
  it('keeps markup as plain text: nothing in a description becomes a tag', () => {
    expect(markdown('<img src=x onerror=alert(1)>')).toEqual([{ t: 'p', children: [{ t: 'text', text: '<img src=x onerror=alert(1)>' }] }]);
  });
});
