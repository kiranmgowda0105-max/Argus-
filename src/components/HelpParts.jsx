import { Link } from 'react-router-dom';
import { ChevronLeft, Phone, Scale } from 'lucide-react';
import { LEGAL_DISCLAIMER } from '../lib/helpContent.js';

// Big red "Call 112" button. Opens the phone dialler only; ARGUS never calls or messages the police itself.
export function Call112({ className = '' }) {
  return (
    <a
      href="tel:112"
      className={`flex min-h-16 items-center gap-3 rounded-md bg-signal px-4 text-white transition-colors hover:bg-signal-dark ${className}`}
    >
      <Phone aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.25} />
      <span className="flex-1 text-left text-lg font-bold leading-tight">
        Call emergency
        <span className="block text-sm font-normal text-white/85">Police, fire, ambulance</span>
      </span>
      <span className="signage text-[2.5rem]">112</span>
    </a>
  );
}

// "Not legal advice" + sources note shown on every help / rights page.
export function Disclaimer({ children = LEGAL_DISCLAIMER }) {
  return (
    <p className="flex gap-2.5 border-t border-line pt-4 text-xs leading-relaxed text-ink/55">
      <Scale aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink/40" />
      <span>{children}</span>
    </p>
  );
}

export function BackLink({ to = '/help', label = 'Help' }) {
  return (
    <Link to={to} className="-mb-3 -ml-1.5 inline-flex min-h-10 items-center gap-0.5 pr-2 text-sm font-semibold text-brand-700 hover:underline">
      <ChevronLeft aria-hidden="true" className="size-5" /> {label}
    </Link>
  );
}

// Scrollable page body with the usual width and padding.
export function HelpPage({ children }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-xl space-y-6 px-4 pb-12 pt-5">{children}</div>
    </div>
  );
}

export function PageTitle({ children, intro }) {
  return (
    <div className="space-y-1">
      <h1 className="display text-[2rem] leading-[1.05]">{children}</h1>
      {intro && <p className="leading-relaxed text-ink/70">{intro}</p>}
    </div>
  );
}
