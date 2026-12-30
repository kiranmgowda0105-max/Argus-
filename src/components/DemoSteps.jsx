// What the panel shows in each step of the simulation. t = seconds since the step opened.
// Planner parts are the app's real components. The ride, SOS and "Are you OK?" parts only look like the real ones,
// on purpose: nothing in here can send an alert or make a call.
import { memo, useEffect, useRef, useState } from 'react';
import { BookOpenText, Check, CircleCheck, HeartHandshake, ListChecks, MessageSquare, Navigation, Phone, PhoneCall, Radio, RotateCcw, Route, Siren, Smartphone, Star, Users } from 'lucide-react';
import RouteCard from './RouteCard.jsx';
import RouteVerdict from './RouteVerdict.jsx';
import SafetySlider from './SafetySlider.jsx';
import WhyPanel from './WhyPanel.jsx';
import { ROUTE_COLORS } from './MapView.jsx';
import { Button, ButtonLink, List, ListRow, Notice, Segmented } from './ui.jsx';
import { displayBand } from '../lib/scoring.js';
import { DEMO, LIMIT_M, PLATE } from '../lib/demoRide.js';

const band = '-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x';
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// On a phone the new part may be below the fold: scroll the panel just far enough to show it.
function useReveal(show) {
  const ref = useRef(null);
  useEffect(() => {
    const panel = ref.current?.closest('[data-panel]');
    if (!show || !panel) return;
    const hidden = ref.current.getBoundingClientRect().bottom + 16 - panel.getBoundingClientRect().bottom;
    if (hidden > 0) panel.scrollBy({ top: hidden, behavior: 'smooth' });
  }, [show]);
  return ref;
}

// A Telegram message as the family sees it. Fades in when `show` turns true; keeps its place before that.
function FamilyMessage({ show, tone = 'border-brand-600', title, children }) {
  const ref = useReveal(show);
  return (
    <section ref={ref} aria-live="polite" className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink/60">
        <MessageSquare aria-hidden="true" className="size-4" /> On her mother's phone, in Telegram
      </h3>
      <div className={`${band} border-l-4 sm:border-l-4 ${tone} px-4 py-3.5 transition-all duration-500 ${show ? 'opacity-100' : 'translate-y-3 opacity-0'}`} aria-hidden={!show}>
        <p className="font-bold leading-snug">{title}</p>
        <div className="mt-1 space-y-0.5 text-sm leading-relaxed text-ink/75">{children}</div>
      </div>
    </section>
  );
}

export const PlanStep = memo(function PlanStep({ routes, rec, selectedId, onSelect, weight, onWeight, reveal }) {
  const ref = useReveal(reveal);
  return (
    <>
      <RouteVerdict routes={routes} recommendedId={rec.recommendedId} />
      <ul ref={ref} className={`${band} divide-y divide-line sm:overflow-hidden`}>
        {routes.map((r, i) => (
          <RouteCard key={r.id} route={r} index={i} color={ROUTE_COLORS[i]} fastest={r.id === rec.fastestId} safest={r.id === rec.safestId} recommended={r.id === rec.recommendedId} selected={r.id === selectedId} onSelect={() => onSelect(r.id)} />
        ))}
      </ul>
      <p className="text-sm leading-relaxed text-ink/65">Dots on the map are reported problems. Zoom in to see the risky parts of a route in orange or red.</p>
      <SafetySlider value={weight} onChange={onWeight} routes={routes} recommendedId={rec.recommendedId} fastestId={rec.fastestId} />
    </>
  );
});

const TIMES = [{ value: 'day', label: '2:00 pm' }, { value: 'night', label: '9:30 pm' }];
export const WhyStep = memo(function WhyStep({ route, index, time, onTime }) {
  return (
    <>
      <Segmented label="Leaving at" options={TIMES} value={time} onChange={onTime} />
      <WhyPanel route={route} index={index} />
    </>
  );
});

export function StartStep({ t, score }) {
  const started = t > 2.5;
  return (
    <>
      <List>
        <ListRow icon={Route} title={`${DEMO.from.name} to ${DEMO.to.name}`} subtitle={`Route 2, safety score ${score}`} />
        <ListRow icon={Smartphone} title={<span className="num">Vehicle {PLATE}</span>} subtitle="Typed in, or a photo of the number plate" />
        <ListRow icon={Users} title="Amma and Appa will be told" subtitle="Trusted contacts, linked on Telegram" trailing={<Check aria-hidden="true" className="size-5 text-safe" strokeWidth={2.5} />} />
      </List>
      <div className={`flex h-14 items-center justify-center gap-2 rounded-md text-lg font-semibold text-white transition-colors ${started ? 'bg-safe' : 'bg-ink'}`}>
        {started ? <><CircleCheck aria-hidden="true" className="size-5" /> Ride started</> : 'Start ride'}
      </div>
      <FamilyMessage show={t > 3.3} title="🛡️ Ananya started a ride with ARGUS">
        <p>From {DEMO.from.name} to {DEMO.to.name}</p>
        <p>🚘 Auto · <b>{PLATE}</b></p>
        <p>⏰ Expected arrival: <b>9:50 pm</b></p>
        <p>🔴 Live tracking link</p>
      </FamilyMessage>
    </>
  );
}

export function LiveStep({ share }) {
  return (
    <>
      <div className={`${band} flex items-end justify-between gap-3 px-4 py-4`}>
        <p>
          <span className="block text-sm font-semibold text-ink/60">Time left</span>
          <span className="signage mt-1 block text-[3.4rem]">{mmss(1200 - share * 360)}</span>
        </p>
        <p className="text-right">
          <span className="block text-sm font-semibold text-ink/60">Arrive by</span>
          <span className="signage mt-1 block text-[2rem]">9:50 pm</span>
        </p>
      </div>
      <List>
        <ListRow icon={Radio} title="Location sent every 20 seconds" subtitle="Only during a ride. Rides are deleted after 7 days." />
        <ListRow icon={Smartphone} title="Show the driver the route" subtitle="A big map that says “Please follow this route”" />
        <ListRow icon={Navigation} title="Same route in Google Maps" subtitle="The driver's link never shows her live location" />
      </List>
    </>
  );
}

export function OffStep({ metres }) {
  const over = metres > LIMIT_M;
  return (
    <>
      <div className={`${band} px-4 py-4`}>
        <p className="text-sm font-semibold text-ink/60">Distance from the nearest suggested route</p>
        <p className={`signage mt-1.5 text-[3.4rem] ${over ? 'text-risk' : 'text-ink'}`}>{metres} m</p>
        <div className="relative mt-4 h-2.5 rounded-full bg-line" aria-hidden="true">
          <div className={`h-full rounded-full ${over ? 'bg-risk' : 'bg-brand-600'}`} style={{ width: `${Math.min(100, (metres / 500) * 100)}%` }} />
          <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${(LIMIT_M / 500) * 100}%` }} />
        </div>
        <p className="relative mt-2 h-4 text-xs font-semibold text-ink/60">
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(LIMIT_M / 500) * 100}%` }}>Limit {LIMIT_M} m</span>
        </p>
      </div>
      <Notice tone={over ? 'error' : 'info'}>
        {over ? 'Off the route. After two location updates in a row, ARGUS checks on her.' : 'Taking another suggested route is fine. Only leaving all of them counts.'}
      </Notice>
    </>
  );
}

export function OkStep({ t, onSos }) {
  const [answered, setAnswered] = useState(false);
  const left = Math.max(0, 120 - Math.max(0, t - 1.5) * 24); // sped up: 2 minutes in 5 seconds
  const alerted = !answered && left <= 0;
  if (answered) {
    return (
      <>
        <Notice tone="success"><b>Answered in time.</b> Her family gets no alert, and ARGUS does not ask about the route again for 5 minutes.</Notice>
        <Button variant="secondary" block icon={RotateCcw} onClick={() => setAnswered(false)}>See what happens with no answer</Button>
      </>
    );
  }
  return (
    <>
      <div className="space-y-3 rounded-md bg-[#f6c343] p-4 text-center text-[#3a2600]">
        <p className="display text-3xl">Are you OK?</p>
        {alerted ? (
          <p className="rounded-md bg-risk px-3 py-3.5 text-sm font-semibold text-white">No answer in time, so your trusted contacts were alerted.</p>
        ) : (
          <p className="text-sm font-semibold">Your contacts will be alerted in <span className="signage ml-1 align-middle text-[2.4rem]">{mmss(left)}</span></p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setAnswered(true)} className="flex min-h-14 items-center justify-center gap-2 rounded-md bg-safe text-lg font-bold text-white"><CircleCheck aria-hidden="true" className="size-5" /> I'm OK</button>
          <button type="button" onClick={onSos} className="flex min-h-14 items-center justify-center gap-2 rounded-md bg-signal text-lg font-bold text-white"><Siren aria-hidden="true" className="size-5" /> Send SOS</button>
        </div>
        <p className="text-xs">Try the buttons. The countdown is sped up here.</p>
      </div>
      <FamilyMessage show={alerted} tone="border-risk" title="⚠️ Ananya's ride left the planned route">
        <p>More than {LIMIT_M} m from every suggested route, and no answer to “Are you OK?” within 2 minutes.</p>
        <p>🚘 Auto · <b>{PLATE}</b></p>
        <p>📍 Last known location and 🔴 live tracking</p>
        <p>Try calling Ananya. If you think she is in danger, call <b>112</b>.</p>
      </FamilyMessage>
    </>
  );
}

export function SosStep({ t }) {
  const count = Math.ceil(4 - t);
  const sent = t >= 4;
  return (
    <>
      <div className="flex gap-2" aria-hidden="true">
        <div className="relative flex h-16 flex-1 items-center justify-center gap-2.5 overflow-hidden rounded-md bg-signal text-white">
          {t > 1 && !sent && <span className="absolute inset-y-0 left-0 bg-white/20" style={{ width: `${((t - 1) / 3) * 100}%` }} />}
          {t > 1 && !sent ? <span className="relative flex items-center gap-3"><span className="signage text-[2.4rem]">{count}</span><span className="text-sm font-semibold">Sending SOS</span></span> : <><Siren className="size-6" strokeWidth={2.25} /><span className="signage text-[2.4rem] tracking-[0.04em]">SOS</span></>}
        </div>
        <div className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-md bg-ink text-white"><Phone className="size-6" strokeWidth={2.25} /><span className="font-bold">Call</span><span className="signage text-[2.4rem]">112</span></div>
      </div>
      <p className={`rounded-md bg-safe-soft px-3 py-2.5 text-sm font-semibold text-[#124d30] transition-opacity duration-500 ${sent ? 'opacity-100' : 'opacity-0'}`}>SOS sent to 2 of 2 contacts with your location.</p>
      <FamilyMessage show={t > 4.6} tone="border-signal" title="🆘 SOS from Ananya">
        <p>Ananya pressed the SOS button in ARGUS and may need help now.</p>
        <p>📍 Her location, the vehicle number and live tracking</p>
      </FamilyMessage>
      <List>
        <ListRow icon={MessageSquare} title="No internet? SMS is ready" subtitle="Her SMS app opens with the message written. She presses Send." />
        <ListRow icon={PhoneCall} title="ARGUS never contacts the police by itself" subtitle="She decides, with one tap on Call 112" />
      </List>
    </>
  );
}

export function HomeStep({ arrived }) {
  return (
    <>
      <div className={`-mx-4 px-4 py-5 text-white transition-colors duration-500 sm:mx-0 sm:rounded-md ${arrived ? 'bg-safe' : 'bg-ink'}`}>
        {arrived ? <CircleCheck aria-hidden="true" className="mb-2 size-9" /> : <Navigation aria-hidden="true" className="mb-2 size-9" />}
        <p className="display text-[2rem]">{arrived ? 'You reached safely' : 'Back on the route'}</p>
        <p className="mt-1 leading-snug text-white/90">{arrived ? 'Your contacts were told you arrived. Live tracking has stopped.' : 'Her mother sees it on the map straight away.'}</p>
      </div>
      <FamilyMessage show={arrived} tone="border-safe" title={`✅ Ananya reached ${DEMO.to.name} safely`}>
        <p>at 9:47 pm.</p>
        <p>Live tracking has stopped.</p>
      </FamilyMessage>
    </>
  );
}

function ScoreBox({ label, route, faded }) {
  const b = displayBand(route.safety);
  return (
    <div className={`flex-1 px-4 py-3.5 transition-opacity duration-500 ${faded ? 'opacity-25' : ''}`}>
      <p className="text-sm font-semibold text-ink/60">{label}</p>
      <p className="mt-1.5" style={{ color: b.hex }}><span className="signage text-[3rem]">{Math.round(route.safety.score)}</span> <span className="text-sm font-bold">{b.label}</span></p>
    </div>
  );
}

export function ReportStep({ t, before, after }) {
  const ref = useReveal(t > 4.5);
  const stars = Math.min(4, Math.floor(t * 2.5));
  return (
    <>
      <div className={`${band} flex flex-wrap items-center justify-between gap-2 px-4 py-3`}>
        <p className="font-bold">Rate the route</p>
        <p className="flex gap-1" role="img" aria-label="4 of 5 stars">{[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden="true" className={`size-7 ${n <= stars ? 'fill-[#e5a50a] text-[#e5a50a]' : 'text-ink/25'}`} strokeWidth={1.75} />)}</p>
      </div>
      <div ref={ref} className={band}>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <span className="size-3.5 shrink-0 rounded-full bg-[#ca8a04]" aria-hidden="true" />
          <p className="flex-1 font-bold leading-snug">Poor lighting <span className="block text-sm font-normal text-ink/60">Pin on the map, with a photo if she wants</span></p>
          <span className={`text-sm font-semibold ${t > 5 ? 'text-safe' : 'text-caution'}`}>{t < 2.5 ? '' : t > 5 ? 'Approved' : 'Waiting for review'}</span>
        </div>
        <div className="flex divide-x divide-line">
          <ScoreBox label="Route 2 before" route={before} />
          <ScoreBox label="Route 2 after" route={after} faded={t < 5} />
        </div>
      </div>
      <p className="text-sm leading-relaxed text-ink/65">Others can confirm the problem. When it is fixed, people can mark it fixed and the score goes back up.</p>
    </>
  );
}

export function HelpStep({ onReplay }) {
  return (
    <>
      <List>
        <ListRow to="/help/helplines" icon={PhoneCall} title="Helplines" subtitle="112 emergency, 181 women helpline and more" />
        <ListRow to="/help/rights" icon={BookOpenText} title="Know your rights" subtitle="FIR, Zero FIR, POSH, online harassment" />
        <ListRow to="/help/what-to-do" icon={ListChecks} title="What to do" subtitle="Simple steps for common situations" />
        <ListRow to="/support" icon={HeartHandshake} title="Support near you" subtitle="Police, hospitals, NGOs and safe places (needs login)" />
      </List>
      <div className="space-y-2.5">
        <ButtonLink to="/" block size="lg" icon={Route}>Plan my own route</ButtonLink>
        <Button variant="secondary" block icon={RotateCcw} onClick={onReplay}>Watch again</Button>
      </div>
    </>
  );
}
