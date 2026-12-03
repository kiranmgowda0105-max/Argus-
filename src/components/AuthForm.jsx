// Shared layout and inputs for the Login and Register pages.
export function AuthCard({ title, children }) {
  return (
    <div className="flex min-h-full items-start justify-center overflow-y-auto p-4 pt-10">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow">
        <h1 className="mb-5 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input {...props} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base focus:border-indigo-600 focus:outline-none" />
    </label>
  );
}

export function SubmitButton({ busy, children }) {
  return (
    <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 text-lg font-semibold text-white disabled:opacity-60">
      {children}
    </button>
  );
}
