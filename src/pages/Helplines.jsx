import { HELPLINES, HELPLINES_CHECKED_ON } from '../lib/helpContent.js';
import { BackLink, Disclaimer, HelpPage } from '../components/HelpParts.jsx';

export default function Helplines() {
  return (
    <HelpPage>
      <BackLink />
      <h1 className="text-2xl font-bold">Helplines</h1>
      <p className="text-sm text-slate-600">Tap a number to open your phone's dialler. ARGUS never calls anyone for you.</p>
      <ul className="space-y-3">
        {HELPLINES.map((h) => (
          <li key={h.id} className={`rounded-xl bg-white p-4 shadow-sm ${h.emergency ? 'ring-2 ring-red-600' : ''}`}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{h.name}</p>
                <p className="mt-1 text-sm text-slate-700">{h.purpose}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {h.hours} ·{' '}
                  <a href={h.source} target="_blank" rel="noopener noreferrer" className="underline">Source: {h.sourceName}</a>
                </p>
              </div>
              <a
                href={`tel:${h.number}`}
                aria-label={`Call ${h.name}, ${h.number}`}
                className={`flex h-14 min-w-24 shrink-0 items-center justify-center rounded-xl px-3 text-xl font-bold text-white ${h.emergency ? 'bg-red-700' : 'bg-indigo-700'}`}
              >
                {h.number}
              </a>
            </div>
          </li>
        ))}
      </ul>
      <Disclaimer>
        Numbers checked against the linked official sources on {HELPLINES_CHECKED_ON}. Services and hours can change. In an emergency always call 112. Not professional or legal advice.
      </Disclaimer>
    </HelpPage>
  );
}
