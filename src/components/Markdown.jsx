import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { parseMarkdown } from '../lib/markdown.js';

function Inline({ parts }) {
  return parts.map((p, i) => {
    if (p.b !== undefined) return <strong key={i}>{p.b}</strong>;
    if (p.a !== undefined) {
      return p.href.startsWith('/') ? (
        <Link key={i} to={p.href} className="font-semibold text-brand-700 underline">{p.a}</Link>
      ) : (
        <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">{p.a}</a>
      );
    }
    return <Fragment key={i}>{p.text}</Fragment>;
  });
}

// Renders the small Markdown subset from src/lib/markdown.js as React elements (never as raw HTML).
export default function Markdown({ source }) {
  return parseMarkdown(source).map((b, i) => {
    if (b.type === 'h1') return <h1 key={i} className="display mb-4 text-[2rem] leading-[1.05]"><Inline parts={b.inline} /></h1>;
    if (b.type === 'h2') return <h2 key={i} className="display mb-2 mt-7 border-t border-line pt-5 text-xl"><Inline parts={b.inline} /></h2>;
    if (b.type === 'p') return <p key={i} className="mb-3 leading-relaxed text-ink/85"><Inline parts={b.inline} /></p>;
    const ListTag = b.type === 'ol' ? 'ol' : 'ul';
    return (
      <ListTag key={i} className={`mb-3 space-y-2 pl-5 leading-relaxed text-ink/85 ${b.type === 'ol' ? 'list-decimal' : 'list-disc'}`}>
        {b.items.map((item, j) => <li key={j}><Inline parts={item} /></li>)}
      </ListTag>
    );
  });
}
