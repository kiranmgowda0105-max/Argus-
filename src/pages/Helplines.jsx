import { ExternalLink } from 'lucide-react';
import { HELPLINES, HELPLINES_CHECKED_ON } from '../lib/helpContent.js';
import { BackLink, Disclaimer, HelpPage, PageTitle } from '../components/HelpParts.jsx';

// A departures board: the number is the tap target, set large in signage numerals.
export default function Helplines() {
  return (
    <HelpPage>
      <BackLink />
      <PageTitle intro="Tap a number to open your phone's dialler. ARGUS never calls anyone for you.">Helplines</PageTitle>
      <ul className="-mx-4 divide-y divide-line border-y border-line bg-white sm:mx-0 sm:overflow-hidden sm:rounded-md sm:border-x">
        {HELPLINES.map((h) => (
          <li key={h.id} className={h.emergency ? 'bg-signal text-white' : ''}>
            <a href={`tel:${h.number}`} aria-label={`Call ${h.name}, ${h.number}`} className="group flex items-start gap-4 px-4 pb-3 pt-4">
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-snug">{h.name}</span>
                <span className={`mt-1 block text-sm leading-snug ${h.emergency ? 'text-white/85' : 'text-ink/65'}`}>{h.purpose}</span>
              </span>
              <span className={`signage shrink-0 pt-0.5 text-[2.75rem] group-hover:underline ${h.emergency ? '' : 'text-ink'}`}>{h.number}</span>
            </a>
            <p className={`flex flex-wrap gap-x-3 px-4 pb-4 text-xs ${h.emergency ? 'text-white/80' : 'text-ink/55'}`}>
              <span>{h.hours}</span>
              <a
                href={h.source}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline ${h.emergency ? 'text-white' : 'text-brand-700'}`}
              >
                Source: {h.sourceName}
                <ExternalLink aria-hidden="true" className="size-3" />
              </a>
            </p>
          </li>
        ))}
      </ul>
      <Disclaimer>
        Numbers checked against the linked official sources on {HELPLINES_CHECKED_ON}. Services and hours can change. In an emergency always call 112. Not
        professional or legal advice.
      </Disclaimer>
    </HelpPage>
  );
}
