import { Link, useParams } from 'react-router-dom';
import Markdown from '../components/Markdown.jsx';
import { RIGHTS, rightsBySlug } from '../lib/helpContent.js';
import { BackLink, Call112, Disclaimer, HelpPage } from '../components/HelpParts.jsx';

// /help/rights → topic list; /help/rights/:topic → one page from src/data/rights/<topic>.md
export default function Rights() {
  const { topic } = useParams();

  if (!topic) {
    return (
      <HelpPage>
        <BackLink />
        <h1 className="text-2xl font-bold">Your rights</h1>
        <p className="text-sm text-slate-600">Plain-language guides using the criminal laws in force since 1 July 2024 (BNS, BNSS, BSA).</p>
        <ul className="space-y-2">
          {RIGHTS.map((r) => (
            <li key={r.slug}>
              <Link to={`/help/rights/${r.slug}`} className="flex min-h-16 items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.title}</span>
                  <span className="block text-sm text-slate-600">{r.summary}</span>
                </span>
                <span className="text-slate-400" aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
        <Disclaimer />
      </HelpPage>
    );
  }

  const page = rightsBySlug(topic);
  if (!page) {
    return (
      <HelpPage>
        <BackLink to="/help/rights" label="Your rights" />
        <p>This topic was not found.</p>
      </HelpPage>
    );
  }
  return (
    <HelpPage>
      <BackLink to="/help/rights" label="Your rights" />
      <Disclaimer />
      <article className="rounded-xl bg-white p-4 shadow-sm">
        <Markdown source={page.source} />
      </article>
      <Call112 />
      <Link to="/help/helplines" className="flex h-12 items-center justify-center rounded-xl border border-indigo-700 font-semibold text-indigo-700">
        All helplines
      </Link>
    </HelpPage>
  );
}
