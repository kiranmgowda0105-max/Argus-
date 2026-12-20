// Content for the Help section: helplines, rights pages and "What to do if…" flows.
// Text lives in src/data/ so it can be checked and edited without touching code.
import helplinesData from '../data/helplines.json';
import whatToDoData from '../data/whatToDo.json';
import { markdownTitle } from './markdown.js';

const files = import.meta.glob('../data/rights/*.md', { query: '?raw', import: 'default', eager: true });

// Order and one-line summaries for the topic list.
const TOPICS = [
  { slug: 'fir', summary: 'How to report a crime and what the police must do' },
  { slug: 'zero-fir', summary: 'File at any police station, wherever it happened' },
  { slug: 'posh', summary: 'Sexual harassment at work: committees and deadlines' },
  { slug: 'cyber-harassment', summary: 'Stalking, abuse, morphed or private photos online' },
];

export const RIGHTS = TOPICS.map((t) => {
  const source = files[`../data/rights/${t.slug}.md`];
  if (!source) throw new Error(`Missing rights page src/data/rights/${t.slug}.md`);
  return { ...t, title: markdownTitle(source), source };
});

export const rightsBySlug = (slug) => RIGHTS.find((r) => r.slug === slug) ?? null;

export const HELPLINES = helplinesData.helplines;
export const HELPLINES_CHECKED_ON = helplinesData.checkedOn;
export const WHAT_TO_DO = whatToDoData.flows;

export const LEGAL_DISCLAIMER =
  'This is general information, not professional or legal advice. Laws and numbers can change: check the official source, or call NALSA 15100 for free legal help.';
