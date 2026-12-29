import { useState } from 'react';
import { CATEGORY_LABELS, CATEGORY_HELP, CATEGORY_COLORS } from '../lib/config.js';
import { Camera, Send } from 'lucide-react';
import { Button, Fine, Notice } from './ui.jsx';

const CATEGORIES = Object.keys(CATEGORY_LABELS);

// Category, comment and optional photo. The pin comes from the map on the Report page.
export default function ReportForm({ hasPin, busy, onSubmit, onCategory, duplicate = null }) {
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
    <form onSubmit={handleSubmit} className="space-y-5">
      <fieldset>
        <legend className="mb-2 px-1 font-bold">What is the problem?</legend>
        <div className="grid grid-cols-2 gap-2">
          {CATEGORIES.map((c) => {
            const on = category === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCategory(c);
                  onCategory?.(c);
                }}
                aria-pressed={on}
                className={`min-h-20 rounded-md p-3 text-left transition-colors ${on ? 'border border-ink bg-ink text-white' : 'border border-ink/20 bg-white hover:border-ink/45'}`}
              >
                <span className="flex items-center gap-2 font-bold">
                  <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c] }} aria-hidden="true" />
                  {CATEGORY_LABELS[c]}
                </span>
                <span className={`mt-1 block text-xs leading-snug ${on ? 'text-white/75' : 'text-ink/60'}`}>{CATEGORY_HELP[c]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {duplicate}

      <label className="block">
        <span className="mb-1.5 block px-1 font-bold">
          What happened? <span className="font-normal text-ink/55">(optional)</span>
        </span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="e.g. Streetlights off for the last week near the bus stop"
          className="w-full rounded-md border border-line bg-white p-3 text-base placeholder:text-ink/40 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
        />
        <span className="mt-1 flex justify-between gap-3 px-1 text-xs text-ink/55">
          <span>No names, phone numbers or descriptions of people.</span>
          <span className="num shrink-0">{comment.length}/500</span>
        </span>
      </label>

      <div>
        <span className="mb-1.5 block px-1 font-bold">
          Photo of the place <span className="font-normal text-ink/55">(optional)</span>
        </span>
        {preview ? (
          <div className="flex items-center gap-3 rounded-md bg-white p-2">
            <img src={preview} alt="Selected" className="size-20 rounded-lg object-cover" />
            <label className="cursor-pointer text-sm font-semibold text-brand-700 underline">
              Change
              <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
            </label>
            <Button variant="quiet" size="sm" onClick={() => pickPhoto({ target: { files: [] } })} className="ml-auto text-risk">
              Remove
            </Button>
          </div>
        ) : (
          <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-ink/30 bg-white px-4 font-semibold text-ink/75 hover:bg-mist/60">
            <Camera aria-hidden="true" className="size-5 text-brand-700" />
            Add a photo
            <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
          </label>
        )}
        <p className="mt-1.5 px-1 text-xs leading-relaxed text-ink/55">
          Photograph the place, not people's faces. The photo is shrunk and its location data removed before upload.
        </p>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      <div className="space-y-2">
        <Button type="submit" disabled={busy} block size="lg" icon={busy ? undefined : Send}>
          {busy ? 'Sending…' : 'Send report'}
        </Button>
        <Fine className="px-1">Reports are checked by a moderator before they appear on the map or affect route scores.</Fine>
      </div>
    </form>
  );
}
