// The little Markdown that event descriptions on webuddhist.com are written in: paragraphs,
// headings, bulleted and numbered lists, bold, italics and links. It is read into a plain tree
// (tested in Node) and built into the page with text nodes only, so nothing in a description
// can become markup or script; links go only to http and https addresses.

export type Inline =
  | { t: 'text'; text: string }
  | { t: 'br' }
  | { t: 'b' | 'i'; children: Inline[] }
  | { t: 'a'; href: string; text: string };

export type Block =
  | { t: 'p'; children: Inline[] }
  | { t: 'h'; children: Inline[] }
  | { t: 'ul' | 'ol'; items: Inline[][] };

const safeHref = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
};

// **bold**, __bold__, [text](url), a bare address, *italic*, _italic_ (not inside_words)
const INLINE = /\*\*(.+?)\*\*|__(.+?)__|\[([^\]\n]+)\]\(\s*([^)\s]+)\s*\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])|(?<![\p{L}\p{N}*\\])\*(?![\s*])(.+?)(?<![\s\\])\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_\\])_(?![\s_])(.+?)(?<![\s\\])_(?![\p{L}\p{N}_])/gu;

const unescape = (s: string) => s.replace(/\\([\\`*_{}[\]()#+\-.!>])/g, '$1');

export function inline(src: string): Inline[] {
  const out: Inline[] = [];
  const text = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last?.t === 'text') last.text += unescape(s);
    else out.push({ t: 'text', text: unescape(s) });
  };
  let at = 0;
  for (const m of src.matchAll(INLINE)) {
    text(src.slice(at, m.index));
    at = m.index! + m[0].length;
    const [, b1, b2, label, href, bare, i1, i2] = m;
    if (b1 ?? b2) out.push({ t: 'b', children: inline(b1 ?? b2) });
    else if (i1 ?? i2) out.push({ t: 'i', children: inline(i1 ?? i2) });
    else if (label !== undefined) {
      const url = safeHref(href);
      if (url) out.push({ t: 'a', href: url, text: unescape(label) });
      else text(label);
    } else if (bare) {
      const url = safeHref(bare);
      if (url) out.push({ t: 'a', href: url, text: bare });
      else text(bare);
    }
  }
  text(src.slice(at));
  return out;
}

/** lines run together within a paragraph keep their breaks, as they were typed */
const lines = (ls: string[]) => ls.flatMap((l, i): Inline[] => (i ? [{ t: 'br' }, ...inline(l)] : inline(l)));

export function markdown(src: string): Block[] {
  const blocks: Block[] = [];
  // the paragraph or list being read
  const open: { para: string[]; list: { t: 'ul' | 'ol'; items: string[][] } | null } = { para: [], list: null };
  const flush = () => {
    if (open.para.length) blocks.push({ t: 'p', children: lines(open.para) });
    if (open.list) blocks.push({ t: open.list.t, items: open.list.items.map(lines) });
    open.para = [];
    open.list = null;
  };
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const bullet = /^[-*+•]\s+(.*)$/.exec(line);
    const number = /^\d{1,3}[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*?)\s*#*$/.exec(line);
    if (!line) flush();
    else if (heading) {
      flush();
      blocks.push({ t: 'h', children: inline(heading[1]) });
    } else if (bullet || number) {
      const kind = bullet ? 'ul' : 'ol';
      if (open.para.length || open.list?.t !== kind) flush();
      open.list ??= { t: kind, items: [] };
      open.list.items.push([(bullet ?? number)![1]]);
    } else if (open.list && /^\s{2,}/.test(raw)) {
      // an indented line carries on the item above it
      open.list.items[open.list.items.length - 1].push(line);
    } else {
      if (open.list) flush();
      open.para.push(line.replace(/^>\s?/, ''));
    }
  }
  flush();
  return blocks;
}

function build(doc: Document, parts: Inline[], into: Node) {
  for (const p of parts) {
    if (p.t === 'text') into.appendChild(doc.createTextNode(p.text));
    else if (p.t === 'br') into.appendChild(doc.createElement('br'));
    else if (p.t === 'a') {
      const a = doc.createElement('a');
      a.href = p.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = p.text;
      into.appendChild(a);
    } else {
      const el = doc.createElement(p.t === 'b' ? 'strong' : 'em');
      build(doc, p.children, el);
      into.appendChild(el);
    }
  }
}

/** Markdown as page content: text nodes and a few plain elements, nothing else */
export function renderMarkdown(src: string, doc: Document = document): DocumentFragment {
  const frag = doc.createDocumentFragment();
  for (const b of markdown(src)) {
    if ('items' in b) {
      const list = doc.createElement(b.t);
      for (const item of b.items) {
        const li = doc.createElement('li');
        build(doc, item, li);
        list.appendChild(li);
      }
      frag.appendChild(list);
    } else {
      const el = doc.createElement(b.t === 'h' ? 'h5' : 'p');
      build(doc, b.children, el);
      frag.appendChild(el);
    }
  }
  return frag;
}
