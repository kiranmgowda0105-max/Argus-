// Shared building blocks (design brief: docs/ui-brief.md, "Wayfinding").
// Page = one paper surface. Groups = full-bleed white bands with hairlines. Controls = 6 px radius.
// Ink is the primary action colour; peacock marks selection; signal red is only for SOS / 112.
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const cx = (...parts) => parts.filter(Boolean).join(' ');

// --- Buttons -------------------------------------------------------------------
const VARIANTS = {
  primary: 'bg-ink text-white hover:bg-[#1d3442] active:bg-black disabled:bg-ink/40',
  secondary: 'bg-white text-ink border border-ink/25 hover:border-ink/50 hover:bg-mist active:bg-line disabled:text-ink/40 disabled:border-line',
  quiet: 'bg-transparent text-brand-700 hover:bg-brand-50 active:bg-brand-100 disabled:text-ink/40',
  emergency: 'bg-signal text-white hover:bg-signal-dark active:bg-signal-dark disabled:bg-signal/50',
  safe: 'bg-safe text-white hover:bg-[#19653f] active:bg-[#14532f] disabled:opacity-50',
  danger: 'bg-white text-risk border border-risk/40 hover:bg-risk-soft active:bg-risk-soft disabled:opacity-50',
};
const SIZES = { md: 'min-h-12 px-4 text-base', lg: 'min-h-14 px-5 text-lg', sm: 'min-h-10 px-3 text-sm' };

export function buttonClass({ variant = 'primary', size = 'md', block = false, className = '' } = {}) {
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed',
    VARIANTS[variant],
    SIZES[size],
    block && 'w-full',
    className
  );
}

export function Button({ variant, size, block, className, icon: Icon, children, type = 'button', ...rest }) {
  return (
    <button type={type} className={buttonClass({ variant, size, block, className })} {...rest}>
      {Icon && <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.25} />}
      {children}
    </button>
  );
}

export function ButtonLink({ to, href, variant, size, block, className, icon: Icon, children, external, ...rest }) {
  const cls = buttonClass({ variant, size, block, className });
  const inner = (
    <>
      {Icon && <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.25} />}
      {children}
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
        {inner}
      </a>
    );
  }
  return (
    <Link to={to} className={cls} {...rest}>
      {inner}
    </Link>
  );
}

// --- Page frame ----------------------------------------------------------------
export function Page({ children, wide = false, className = '' }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cx('mx-auto space-y-6 px-4 pb-12 pt-5', wide ? 'max-w-3xl' : 'max-w-xl', className)}>{children}</div>
    </div>
  );
}

export function BackTo({ to, label }) {
  return (
    <Link to={to} className="-ml-1.5 inline-flex min-h-10 items-center gap-0.5 pr-2 text-sm font-semibold text-brand-700 hover:underline">
      <ChevronLeft aria-hidden="true" className="size-5" /> {label}
    </Link>
  );
}

export function PageHeader({ title, back, backLabel = 'Back', intro, action }) {
  return (
    <header className="space-y-1.5">
      {back && <BackTo to={back} label={backLabel} />}
      <div className="flex items-end gap-3">
        <h1 className="display flex-1 text-[2rem] leading-[1.05]">{title}</h1>
        {action}
      </div>
      {intro && <p className="max-w-prose leading-relaxed text-ink/70">{intro}</p>}
    </header>
  );
}

export function SectionTitle({ children, aside }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="display text-lg">{children}</h2>
      {aside}
    </div>
  );
}

// --- Surfaces --------------------------------------------------------------------
// Full-bleed white band on phones (rules top and bottom); a bordered panel on wider screens.
export const bandClass = '-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x';

export function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return (
    <Tag className={cx(bandClass, 'px-4 py-4', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function List({ children, className = '' }) {
  return <ul className={cx(bandClass, 'divide-y divide-line', className)}>{children}</ul>;
}

// One row: plain icon (no tile), title, optional subtitle and trailing element.
export function ListRow({ to, href, onClick, icon: Icon, iconClass = 'text-brand-700', title, subtitle, trailing, chevron = true, external }) {
  const body = (
    <>
      {Icon && <Icon aria-hidden="true" className={cx('mt-0.5 size-5 shrink-0 self-start', iconClass)} strokeWidth={2} />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{title}</span>
        {subtitle && <span className="mt-0.5 block text-sm leading-snug text-ink/60">{subtitle}</span>}
      </span>
      {trailing}
      {chevron && (to || href || onClick) && <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink/35" />}
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3.5 px-4 py-3.5 text-left';
  const interactive = cx(cls, 'transition-colors hover:bg-mist active:bg-line/60');
  return (
    <li>
      {to ? (
        <Link to={to} className={interactive}>{body}</Link>
      ) : href ? (
        <a href={href} className={interactive} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{body}</a>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={interactive}>{body}</button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

// --- Messages ---------------------------------------------------------------------
// A notice is text with a coloured rule on the left, not a box.
const NOTICE = {
  info: 'border-brand-600 text-ink/80',
  warn: 'border-caution text-ink/85',
  error: 'border-risk text-ink/90',
  success: 'border-safe text-ink/85',
};

export function Notice({ tone = 'info', children, className = '' }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={cx('border-l-[3px] py-0.5 pl-3 text-sm leading-relaxed', NOTICE[tone], className)}>
      {children}
    </div>
  );
}

export function Fine({ children, className = '' }) {
  return <p className={cx('text-xs leading-relaxed text-ink/55', className)}>{children}</p>;
}

// --- Inputs -------------------------------------------------------------------------
export const inputClass =
  'h-12 w-full rounded-md border border-ink/20 bg-white px-3.5 text-base text-ink placeholder:text-ink/40 hover:border-ink/35 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10';

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink/55">{hint}</span>}
    </label>
  );
}

// Rectangular toggle tag. Selected = filled ink (or the tone's colour for good / bad tags).
export function Chip({ selected, onClick, children, tone = 'ink', icon: Icon, className = '' }) {
  const on = { ink: 'border-ink bg-ink text-white', brand: 'border-ink bg-ink text-white', safe: 'border-safe bg-safe text-white', risk: 'border-risk bg-risk text-white' }[tone];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors',
        selected ? on : 'border-ink/20 bg-white text-ink/80 hover:border-ink/45',
        className
      )}
    >
      {Icon && <Icon aria-hidden="true" className="size-4" />}
      {children}
    </button>
  );
}

// Segmented control: joined rectangles, selected = ink.
export function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex overflow-hidden rounded-md border border-ink/20 bg-white">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex min-h-12 flex-1 items-center justify-center gap-2 font-semibold transition-colors',
            i > 0 && 'border-l border-ink/20',
            value === o.value ? 'bg-ink text-white' : 'text-ink/70 hover:bg-mist'
          )}
        >
          {o.icon && <o.icon aria-hidden="true" className="size-[18px]" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-start gap-1.5 border-t border-line pt-5">
      {Icon && <Icon aria-hidden="true" className="mb-1 size-7 text-ink/40" strokeWidth={1.75} />}
      <p className="display text-xl">{title}</p>
      {children && <p className="max-w-sm text-ink/65">{children}</p>}
      {action}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <p className="flex items-center gap-2 py-2 text-sm text-ink/60" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
      {label}
    </p>
  );
}
