// Shared layout and inputs for the Login and Register pages.
import { inputClass } from './ui.jsx';

export function AuthCard({ title, intro, children }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-sm px-4 pb-10 pt-8">
        <div className="mb-6 space-y-1">
          <h1 className="display text-[2.25rem] leading-none">{title}</h1>
          {intro && <p className="text-ink/65">{intro}</p>}
        </div>
        <div className="-mx-4 border-y border-line bg-white px-4 py-5 sm:mx-0 sm:rounded-md sm:border-x sm:px-5">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink/80">{label}</span>
      <input {...props} className={inputClass} />
    </label>
  );
}

export function SubmitButton({ busy, children }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-ink text-base font-semibold text-white transition-colors hover:bg-[#1d3442] disabled:bg-ink/40"
    >
      {children}
    </button>
  );
}
