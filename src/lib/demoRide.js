// The simulation at /demo: one saved sample ride, scored by the same engine as the real planner.
// Pure logic only. Nothing here talks to the server, so no trip, alert or report is ever created.
import demo from '../data/demoRide.json';
import { prepareContext, scoreRoute } from './scoring.js';
import { distanceToRoutesKm, lineLengthKm, pointAlong } from './tripMonitor.js';
import { TRIP } from './config.js';

export const DEMO = demo;
export const PLATE = 'KA 05 AB 1234';
export const ROUTE_LINES = demo.routes.map((r) => r.coordinates);
export const CHOSEN = 1; // route 2 is the recommended one

// A fixed evening, so the scores are the same on every visit.
export const demoTime = (time) => (time === 'day' ? new Date(2026, 11, 29, 14, 0) : new Date(2026, 11, 29, 21, 30));
const NOW = demoTime('night');
const dated = (list) => list.map((r) => ({ ...r, created_at: new Date(NOW - r.daysAgo * 864e5).toISOString() }));
export const demoReports = dated(demo.reports);
export const demoNewReport = dated([demo.newReport])[0];

const context = (reports) => prepareContext({ ...demo.env, reports, ratings: dated(demo.ratings), envLoaded: true });
const contexts = {};
export function scoreDemo({ time = 'night', withNewReport = false } = {}) {
  const ctx = (contexts[withNewReport] ??= context(withNewReport ? [...demoReports, demoNewReport] : demoReports));
  return demo.routes.map((r) => ({ ...r, safety: scoreRoute(r, ctx, { when: demoTime(time), now: NOW }) }));
}

// --- The ride: along route 2, a wrong turn, back, and home -------------------------------
function part(line, a, b) {
  const total = lineLengthKm(line);
  const s = pointAlong(line, a * total);
  const e = pointAlong(line, b * total);
  return [s.coord, ...line.slice(s.index, e.index), e.coord];
}
const chosen = ROUTE_LINES[CHOSEN];
export const PATHS = {
  ride: part(chosen, 0, demo.turnAt),
  off: demo.wrongTurn,
  home: [...demo.wayBack, ...part(chosen, demo.joinAt, 1)],
};
const lengths = Object.fromEntries(Object.entries(PATHS).map(([k, p]) => [k, lineLengthKm(p)]));

// Where the bike taxi is after this share (0 to 1) of one part of the ride, and the line it has driven there.
export function moveAlong(name, share) {
  const { coord, index } = pointAlong(PATHS[name], Math.min(1, Math.max(0, share)) * lengths[name]);
  return { me: { lng: coord[0], lat: coord[1] }, trail: [...PATHS[name].slice(0, index), coord] };
}
export const metresOff = (me) => Math.round(distanceToRoutesKm(me, ROUTE_LINES) * 1000);
export const LIMIT_M = TRIP.deviationKm * 1000;

// --- Steps: seconds = how long autoplay stays on it ----------------------------------------
export const STEPS = [
  { id: 'plan', seconds: 13, title: 'Compare the ways home', text: 'Ananya leaves Vijayanagar at 9:30 pm. ARGUS scores every route to Ullal from 0 to 100.' },
  { id: 'why', seconds: 11, title: 'See why it got that score', text: 'Every point is explained. Switch between day and night: the scores change with the time.' },
  { id: 'start', seconds: 10, title: 'Start the ride', text: 'She adds the vehicle number and taps Start. Her family gets a message with a live tracking link.' },
  { id: 'live', seconds: 9, title: 'Family follows live', text: 'Her mother opens the link and watches the ride on a map. No app or login needed.' },
  { id: 'off', seconds: 9, title: 'The driver leaves the route', text: `ARGUS checks how far the ride is from every suggested route. More than ${LIMIT_M} m is a warning sign.` },
  { id: 'ok', seconds: 12, title: 'ARGUS asks: are you OK?', text: 'If she taps “I\'m OK”, nobody is worried. If she can\'t answer in 2 minutes, her family is alerted.' },
  { id: 'sos', seconds: 12, title: 'One tap for help', text: 'SOS sends her location to every trusted contact after 3 seconds. Call 112 is always next to it.' },
  { id: 'home', seconds: 10, title: 'Home safely', text: 'The driver turns back. One tap on “Reached safely” tells everyone, and live tracking stops.' },
  { id: 'report', seconds: 12, title: 'Make it safer for the next woman', text: 'She rates the route and reports a dark street. After a moderator approves it, scores change for everyone.' },
  { id: 'help', seconds: 10, title: 'Help, all in one place', text: 'Helplines and legal rights open even without logging in.' },
];
