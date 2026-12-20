// Tiny Markdown reader for the rights pages (src/data/rights/*.md), so we need no extra library.
// Supports only what those pages use: # / ## headings, paragraphs, "- " and "1. " lists,
// **bold** and [links](https://…). It returns plain data (no HTML strings), and the
// <Markdown> component turns it into React elements, so nothing in a file can inject HTML.

// Only https links and links inside the app ("/help/…") are kept; anything else stays plain text.
export function safeHref(href) {
  const h = String(href || '').trim();
  if (/^https:\/\/[^\s]+$/i.test(h)) return h;
  if (/^\/[a-z0-9/_-]*$/i.test(h)) return h;
  return null;
}

// "**Call 112** now, see [India Code](https://…)" → [{ b }, { text }, { a, href }]
export function parseInline(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ b: m[1] });
    else {
      const href = safeHref(m[3]);
      out.push(href ? { a: m[2], href } : { text: m[2] });
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// Whole document → blocks: { type: 'h1' | 'h2' | 'p', inline } or { type: 'ul' | 'ol', items: [inline] }
export function parseMarkdown(md) {
  const blocks = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', inline: parseInline(para.join(' ')) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of String(md).replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) {
      flushPara();
      flushList();
    } else if ((m = line.match(/^(#{1,2})\s+(.*)$/))) {
      flushPara();
      flushList();
      blocks.push({ type: m[1].length === 1 ? 'h1' : 'h2', inline: parseInline(m[2]) });
    } else if ((m = line.match(/^(?:[-*]|(\d+)\.)\s+(.*)$/))) {
      flushPara();
      const type = m[1] ? 'ol' : 'ul';
      if (list && list.type !== type) flushList();
      list ??= { type, items: [] };
      list.items.push(parseInline(m[2]));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

// First "# Title" of a document.
export function markdownTitle(md) {
  const m = String(md).match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

// Every link in a document (used by tests to check each page cites official sources).
export function markdownLinks(md) {
  return [...String(md).matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => ({ text: m[1], href: m[2] }));
}
