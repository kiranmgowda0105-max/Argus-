import { compareWithFastest } from '../lib/scoring.js';
import { formatMin } from '../lib/geo.js';

const problems = (n) => `${n} reported problem${n === 1 ? '' : 's'}`;
const WHY = {
  police: 'more of it is near a police station',
  activity: 'more of it passes open shops and places',
  mainRoad: 'more of it is on main roads, which matters after dark',
  lighting: 'more of it is lit',
  ratings: 'people who used those roads rated them better',
};

// One plain answer above the route list: is the fastest route fine, or is another one worth it, and why?
export default function RouteVerdict({ routes, recommendedId }) {
  const v = compareWithFastest(routes, recommendedId);
  if (!v) return null;
  const name = (r) => `Route ${routes.indexOf(r) + 1}`;
  const time = v.extraMin > 0 ? `takes ${formatMin(v.extraMin)} more` : 'takes about the same time';

  let title;
  let text;
  if (v.kind === 'fine') {
    title = 'The fastest route is fine';
    text = 'No reported problems on it, so there is no reason to go another way.';
  } else if (v.kind === 'unchecked') {
    title = 'No reported problems on the fastest route';
    text = 'But few people have checked it yet, so look around and report what you see.';
  } else if (v.kind === 'avoids') {
    title = `${name(v.other)} avoids reported problems`;
    text = `The fastest route passes ${problems(v.fastestProblems)}. ${name(v.other)} passes ${v.otherProblems || 'none'} and ${time}.${v.other.safety.confidence.level === 'low' ? ' Few people have checked it, so stay alert.' : ''}`;
  } else if (v.kind === 'streets') {
    title = `${name(v.other)} looks better at this time`;
    text = `It ${time}, and ${WHY[v.reason]}.${v.unchecked ? ' Few people have checked these roads, so this is based mostly on the type of street.' : ''}`;
  } else if (v.kind === 'tradeoff') {
    title = `The fastest route passes ${problems(v.fastestProblems)}`;
    text = `${name(v.other)} scores ${v.gain} points more and ${time}. Move the slider to "Safer" if you prefer it.`;
  } else {
    title = `The fastest route passes ${problems(v.fastestProblems)}`;
    text = 'We found no clearly better way.';
  }
  return (
    <div role="status" className="border-l-[3px] border-brand-600 py-0.5 pl-3">
      <p className="font-bold leading-snug">{title}</p>
      <p className="mt-0.5 text-sm leading-relaxed text-ink/75">{text}</p>
    </div>
  );
}
