import { useState } from 'react';
import { CATEGORY_LABELS, CATEGORY_HELP, CATEGORY_COLORS } from '../lib/config.js';

const CATEGORIES = Object.keys(CATEGORY_LABELS);

// Category, comment and optional photo. The pin comes from the map on the Report page.
export default function ReportForm({ hasPin, busy, onSubmit }) {
  const [category, setCategory] = useState('');
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');

  function pickPhoto(e) {
    const file = e.target.files?.[0] ?? null;
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(file ? URL.createObjectURL(file) : '');
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!hasPin) return setError('Tap the map to mark where it happened.');
    if (!category) return setError('Choose what kind of problem it is.');
    setError('');
    onSubmit({ category, comment, photo });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">What is the problem?</legend>
        <div className="grid grid-cols-2 gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`min-h-20 rounded-xl border-2 bg-white p-3 text-left ${category === c ? 'border-indigo-700 bg-indigo-50' : 'border-slate-200'}`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c] }} />
                {CATEGORY_LABELS[c]}
              </span>
              <span className="mt-1 block text-xs text-slate-600">{CATEGORY_HELP[c]}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">What happened? (optional)</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="e.g. Streetlights off for the last week near the bus stop"
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base focus:border-indigo-600 focus:outline-none"
        />
        <span className="mt-1 flex justify-between text-xs text-slate-500">
          <span>No names, phone numbers or descriptions of people.</span>
          <span>{comment.length}/500</span>
        </span>
      </label>

      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700">Photo of the place (optional)</span>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 font-medium text-slate-700">
          {photo ? 'Change photo' : '📷 Add a photo'}
          <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
        </label>
        {preview && (
          <div className="mt-2 flex items-start gap-3">
            <img src={preview} alt="Selected" className="h-24 w-24 rounded-lg object-cover" />
            <button type="button" onClick={() => pickPhoto({ target: { files: [] } })} className="h-10 rounded-lg px-3 text-sm text-red-700">Remove</button>
          </div>
        )}
        <p className="mt-1 text-xs text-slate-500">Photograph the place, not people's faces. The photo is shrunk and its location data removed before upload.</p>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 text-lg font-semibold text-white disabled:opacity-60">
        {busy ? 'Sending…' : 'Send report'}
      </button>
      <p className="text-xs text-slate-500">Reports are checked by a moderator before they appear on the map or affect route scores.</p>
    </form>
  );
}
