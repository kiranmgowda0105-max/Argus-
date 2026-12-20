import { useParams } from 'react-router-dom';
import { ExternalLink, Phone } from 'lucide-react';
import { ButtonLink, List, ListRow } from '../components/ui.jsx';
import { WHAT_TO_DO } from '../lib/helpContent.js';
import { BackLink, Call112, Disclaimer, HelpPage, PageTitle } from '../components/HelpParts.jsx';

function Action({ a }) {
  if (a.type === 'call') {
    return (
      <ButtonLink href={`tel:${a.number}`} variant={a.number === '112' ? 'emergency' : 'primary'} icon={Phone}>
        {a.label}
      </ButtonLink>
    );
  }
  if (a.type === 'url') {
    return (
      <ButtonLink href={a.href} external variant="secondary" icon={ExternalLink}>
        {a.label}
      </ButtonLink>
    );
  }
  return (
    <ButtonLink to={a.to} variant="secondary">
      {a.label}
    </ButtonLink>
  );
}

// /help/what-to-do → list of situations; /help/what-to-do/:id → short numbered steps + action buttons.
export default function WhatToDo() {
  const { id } = useParams();
  const flow = id ? WHAT_TO_DO.find((f) => f.id === id) : null;

  if (!flow) {
    return (
      <HelpPage>
        <BackLink />
        <PageTitle intro="Short, practical steps for common situations.">What to do if…</PageTitle>
        <Call112 />
        <List>
          {WHAT_TO_DO.map((f) => (
            <ListRow key={f.id} to={`/help/what-to-do/${f.id}`} title={f.title} />
          ))}
        </List>
        <Disclaimer />
      </HelpPage>
    );
  }

  return (
    <HelpPage>
      <BackLink to="/help/what-to-do" label="What to do if…" />
      <PageTitle>{flow.title}</PageTitle>
      <ol className="divide-y divide-line -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x">
        {flow.steps.map((s, i) => (
          <li key={i} className="flex gap-3 p-4">
            <span className="signage w-7 shrink-0 pt-0.5 text-[1.75rem] text-brand-700">
              {i + 1}
            </span>
            <span className="pt-1 leading-relaxed">{s}</span>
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
