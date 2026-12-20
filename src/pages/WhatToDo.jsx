import { Link, useParams } from 'react-router-dom';
import { WHAT_TO_DO } from '../lib/helpContent.js';
import { BackLink, Call112, Disclaimer, HelpPage } from '../components/HelpParts.jsx';

function Action({ a }) {
  const cls = 'flex min-h-12 items-center justify-center rounded-xl px-4 text-center font-semibold';
  if (a.type === 'call') {
    const red = a.number === '112';
    return <a href={`tel:${a.number}`} className={`${cls} text-white ${red ? 'bg-red-700' : 'bg-indigo-700'}`}>📞 {a.label}</a>;
  }
  if (a.type === 'url') {
    return <a href={a.href} target="_blank" rel="noopener noreferrer" className={`${cls} border border-indigo-700 text-indigo-700`}>{a.label} ↗</a>;
  }
  return <Link to={a.to} className={`${cls} border border-indigo-700 text-indigo-700`}>{a.label}</Link>;
}

// /help/what-to-do → list of situations; /help/what-to-do/:id → short numbered steps + action buttons.
export default function WhatToDo() {
  const { id } = useParams();
  const flow = id ? WHAT_TO_DO.find((f) => f.id === id) : null;

  if (!flow) {
    return (
      <HelpPage>
        <BackLink />
        <h1 className="text-2xl font-bold">What to do if…</h1>
        <Call112 />
        <ul className="space-y-2">
          {WHAT_TO_DO.map((f) => (
            <li key={f.id}>
              <Link to={`/help/what-to-do/${f.id}`} className="flex min-h-14 items-center gap-3 rounded-xl bg-white p-3 font-semibold shadow-sm">
                <span className="flex-1">{f.title}</span>
                <span className="text-slate-400" aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
        <Disclaimer />
      </HelpPage>
    );
  }

  return (
    <HelpPage>
      <BackLink to="/help/what-to-do" label="What to do if…" />
      <h1 className="text-2xl font-bold">{flow.title}</h1>
      <ol className="space-y-3">
        {flow.steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-white p-3 shadow-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-700 font-bold text-white">{i + 1}</span>
            <span className="leading-relaxed">{s}</span>
          </li>
        ))}
      </ol>
      <div className="grid gap-2">
        {!flow.actions.some((a) => a.number === '112') && <Call112 />}
        {flow.actions.map((a) => <Action key={a.label} a={a} />)}
      </div>
      <Disclaimer />
    </HelpPage>
  );
}
