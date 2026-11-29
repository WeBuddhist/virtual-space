import { DRESS_IDS, isDress, isWho, type DressId, type Who } from '../shared/looks';
import { MONASTIC, dressFor, type Colour } from './dress';
import { onLangChange, t } from './i18n';

// The dress panel at the side of the screen: who you are (a monk by default, a man or a
// woman) and what you wear. A choice applies at once, is remembered on this device, and is
// sent to everyone in the room.

export interface Choice { who: Who; dress: DressId }
export const DEFAULT_CHOICE: Choice = { who: 'monk', dress: 'tibetan' };

const KEY = 'webuddhist.look';
/** the look this visitor chose last time, or the monk */
export function savedChoice(): Choice {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (j && isWho(j.who) && isDress(j.dress)) return { who: j.who, dress: j.dress };
  } catch { /* storage unavailable or malformed */ }
  return DEFAULT_CHOICE;
}
const save = (c: Choice) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage unavailable */ } };

const SKIN = 0xd8a47c;
const hex = (c: Colour) => `#${(c === 'skin' ? SKIN : c).toString(16).padStart(6, '0')}`;

export interface WardrobeOptions {
  panel: HTMLElement;
  button: HTMLElement;
  initial: Choice;
  /** robes for a monk here, when switching back from lay dress (the temple's own tradition) */
  monkDress: DressId;
  onChange(c: Choice): void;
  onToggle(open: boolean): void;
}

export function wardrobe(o: WardrobeOptions) {
  let choice = o.initial;
  const list = o.panel.querySelector<HTMLElement>('#dress-list')!;
  const whoButtons = [...o.panel.querySelectorAll<HTMLButtonElement>('[data-who]')];

  function render() {
    for (const b of whoButtons) b.setAttribute('aria-pressed', String(b.dataset.who === choice.who));
    list.replaceChildren(...DRESS_IDS.map((id) => {
      const d = dressFor(id, choice.who);
      // the colours that show most: the shirt, the cloth over the shoulder, the skirt or trousers
      const chips = [d.top, ...(d.shawl ? [d.wrap] : d.apron ? [d.accent] : []), d.lower];
      const row = document.createElement('button');
      row.className = 'row dress';
      row.dataset.dress = id;
      row.setAttribute('aria-pressed', String(id === choice.dress));
      row.innerHTML = `<span class="swatch">${chips.map((c) => `<i style="background:${hex(c)}"></i>`).join('')}</span>`
        + `<span class="two-line"><span>${t(`dress-${id}`)}</span><small>${t(`dress-${id}-sub`)}</small></span>`
        + '<svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>';
      return row;
    }));
  }

  function choose(next: Choice) {
    if (next.who === choice.who && next.dress === choice.dress) return;
    choice = next;
    save(choice);
    render();
    o.onChange(choice);
  }

  for (const b of whoButtons) b.addEventListener('click', () => {
    const who = b.dataset.who as Who;
    // robes are a monk's, lay dress a man's or a woman's: changing who brings a dress that suits
    let dress = choice.dress;
    if (who === 'monk' && !MONASTIC.has(dress)) dress = o.monkDress;
    if (who !== 'monk' && MONASTIC.has(dress)) dress = 'jeans';
    choose({ who, dress });
  });
  list.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-dress]');
    if (row) choose({ who: choice.who, dress: row.dataset.dress as DressId });
  });

  const isOpen = () => !o.panel.hidden;
  function toggle(open = !isOpen()) {
    if (open === isOpen()) return;
    o.panel.hidden = !open;
    o.button.setAttribute('aria-expanded', String(open));
    o.onToggle(open);
  }
  o.button.addEventListener('click', () => toggle());
  o.panel.querySelector('[data-close]')!.addEventListener('click', () => toggle(false));
  onLangChange(render);
  render();

  return { get choice() { return choice; }, get open() { return isOpen(); }, close: () => toggle(false) };
}
