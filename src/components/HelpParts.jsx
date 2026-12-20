import { Link } from 'react-router-dom';
import { LEGAL_DISCLAIMER } from '../lib/helpContent.js';

// Big red "Call 112" button. Opens the phone dialler only; ARGUS never calls or messages the police itself.
export function Call112({ className = '' }) {
  return (
    <a
      href="tel:112"
      className={`flex h-14 items-center justify-center gap-2 rounded-xl bg-red-700 text-lg font-bold text-white shadow ${className}`}
    >
      <span aria-hidden="true">📞</span> Call 112 (emergency)
    </a>
  );
}

export function Disclaimer({ children = LEGAL_DISCLAIMER }) {
  return <p className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{children}</p>;
}

export function BackLink({ to = '/help', label = 'Help' }) {
  return (
    <Link to={to} className="mb-3 inline-flex h-10 items-center font-semibold text-indigo-700">
      ← {label}
    </Link>
  );
}

// Scrollable page body with the usual width and padding.
export function HelpPage({ children }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-xl space-y-4 p-4 pb-8">{children}</div>
    </div>
  );
}
