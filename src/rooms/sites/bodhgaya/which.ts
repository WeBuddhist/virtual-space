// Bodh Gaya has two buildings: the real-size temple made from the Blender model (blender/), which
// is the room's own, and the earlier, lighter one (index.ts). The earlier one is kept for devices
// that lose their graphics twice over the new one (blender/recover.ts), and for comparing:
// ?site=before, or ?site=kimi / ?site=hand for one of its two architectures.

export const LOST = 'mahabodhi-lost';

/** how often this visit has lost the graphics while the new temple was in view */
export const losses = () => { try { return Number(sessionStorage.getItem(LOST)) || 0; } catch { return 0; } };

export const isEarlier = (site: string | null, lost: number) => lost > 1 || site === 'before' || site === 'kimi' || site === 'hand';

export const wantsEarlier = () => isEarlier(new URLSearchParams(location.search).get('site'), losses());

/** the address that opens the earlier temple: in a room of its own (main.ts), for its distances are others */
export function earlierUrl(href: string) {
  const url = new URL(href);
  url.searchParams.set('site', 'before');
  url.searchParams.delete('room');
  return url;
}
