// "See how it works": a guided simulation of one sample ride, from planning to reaching home. Public, no login.
// Everything runs in the browser on saved data: no trip is created and nobody is messaged.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import DemoMap from '../components/DemoMap.jsx';
import { HelpStep, HomeStep, LiveStep, OffStep, OkStep, PlanStep, ReportStep, SosStep, StartStep, WhyStep } from '../components/DemoSteps.jsx';
import { SampleBadge } from '../components/Badges.jsx';
import { Button, Fine } from '../components/ui.jsx';
import { recommend } from '../lib/scoring.js';
import { DEFAULT_SAFETY_WEIGHT, SCORE_DISCLAIMER } from '../lib/config.js';
import { CHOSEN, DEMO, LIMIT_M, PATHS, ROUTE_LINES, STEPS, demoNewReport, demoReports, metresOff, moveAlong, scoreDemo } from '../lib/demoRide.js';

const RIDING = ['live', 'off', 'ok', 'sos', 'home'];
const NONE = [];
const ALL_ROUTES = ROUTE_LINES.flat();
const FOCUS = { off: PATHS.off, ok: PATHS.off, sos: PATHS.off };

// Seconds since the step opened, updated about 25 times a second while the tab is visible.
function useStepClock(step, run, seconds) {
  const [clock, setClock] = useState({ run, t: 0 });
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setClock({ run, t: seconds }); // show the end result
    let frame, last, t = 0, shown = 0;
    setClock({ run, t: 0 });
    const tick = (now) => {
      t = Math.min(seconds, t + Math.min(0.1, (now - (last ?? now)) / 1000));
      last = now;
      if (t - shown >= 0.04 || t === seconds) setClock({ run, t: (shown = t) });
      if (t < seconds) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step, run, seconds]);
  return clock.run === run ? clock.t : 0; // never one frame of the previous step's time
}

export default function Simulation() {
  const navigate = useNavigate();
  const [{ step, run }, setPos] = useState({ step: 0, run: 0 });
  const [auto, setAuto] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [picked, setPicked] = useState(null); // route tapped by the user
  const [time, setTime] = useState('night');
  const [weight, setWeight] = useState(DEFAULT_SAFETY_WEIGHT);
  const panel = useRef(null);
  const { id, seconds, title, text } = STEPS[step];
  const t = useStepClock(step, run, seconds);

  const go = useCallback((n) => {
    setPos((p) => ({ step: Math.min(STEPS.length - 1, Math.max(0, n)), run: p.run + 1 }));
    setPicked(null);
    setTime('night');
    panel.current?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (!auto || t < seconds) return;
    if (step < STEPS.length - 1) go(step + 1);
    else setAuto(false);
  }, [auto, t, seconds, step, go]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, [role="radiogroup"]')) return;
      if (e.key === 'ArrowRight') go(step + 1);
      if (e.key === 'ArrowLeft') go(step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, step]);

  // Touching something in a step stops autoplay, so there is time to look around.
  const pick = useCallback((r) => { setAuto(false); setPicked(r); }, []);
  const changeTime = useCallback((v) => { setAuto(false); setTime(v); }, []);
  const changeWeight = useCallback((v) => { setAuto(false); setPicked(null); setWeight(v); }, []);

  const routes = useMemo(() => scoreDemo({ time }), [time]);
  const after = useMemo(() => scoreDemo({ withNewReport: true })[CHOSEN], []);
  const rec = useMemo(() => recommend(routes, weight), [routes, weight]);

  // The plan step first shows the fastest route and its problems, then the recommended one.
  const selectedId = id !== 'plan' ? routes[CHOSEN].id : picked ?? (auto && t < 4.5 ? rec.fastestId : rec.recommendedId);
  const riding = RIDING.includes(id);
  const reports = id === 'plan' || id === 'why' ? demoReports : id === 'report' && t > 2.5 ? REPORTED : NONE;

  // Where the ride is now.
  const share = id === 'live' ? t / seconds : id === 'off' ? t / (seconds - 2) : id === 'home' ? t / 5.5 : 1;
  let ride = {};
  if (id === 'live') ride = { me: moveAlong('ride', share).me };
  else if (id === 'off' || id === 'ok' || id === 'sos') ride = moveAlong('off', share);
  else if (id === 'home') ride = { me: moveAlong('home', share).me };
  const metres = riding && ride.me ? metresOff(ride.me) : 0;
  const last = step === STEPS.length - 1;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[32vh] shrink-0 md:h-full md:flex-1">
        <DemoMap
          routes={routes}
          selectedId={selectedId}
          onSelect={id === 'plan' ? pick : undefined}
          riding={riding}
          reports={reports}
          from={DEMO.from}
          to={DEMO.to}
          focus={FOCUS[id] ? 'off' : 'all'}
          focusPoints={FOCUS[id] ?? ALL_ROUTES}
          me={ride.me}
          trail={ride.trail}
          off={metres > LIMIT_M}
        />
        <p className="absolute left-1/2 top-3 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-md border border-ink/15 bg-white px-3 py-1.5 text-sm font-semibold shadow-[var(--shadow-float)]">
          Simulation, nothing is sent
        </p>
        <button type="button" onClick={() => navigate('/')} aria-label="Close the simulation" className="absolute right-3 top-3 z-[1000] flex size-11 items-center justify-center rounded-md border border-ink/20 bg-white shadow-[var(--shadow-float)]">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <section className="relative z-[1001] -mt-4 flex min-h-0 flex-1 flex-col rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)] md:mt-0 md:w-[440px] md:flex-none md:rounded-none md:border-l md:border-line md:shadow-none" aria-label="Simulation steps">
        <nav className="flex shrink-0 gap-1 px-4 pt-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <button key={s.id} type="button" onClick={() => { setAuto(false); go(i); }} aria-label={`Step ${i + 1}: ${s.title}`} aria-current={i === step ? 'step' : undefined} className="flex h-8 flex-1 items-center">
              <span className="h-1.5 w-full overflow-hidden rounded-full bg-ink/15">
                <span className="block h-full bg-ink" style={{ width: i < step ? '100%' : i === step ? `${auto ? (t / seconds) * 100 : 100}%` : 0 }} />
              </span>
            </button>
          ))}
        </nav>

        <div ref={panel} data-panel className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-xl space-y-4 px-4 pb-6 pt-1">
            <header>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold text-ink/60">
                <span className="num">Step {step + 1} of {STEPS.length}</span>
                <SampleBadge />
              </p>
              <h1 className="display mt-1 text-[1.75rem] leading-tight">{title}</h1>
              <p className="mt-1.5 leading-relaxed text-ink/75">{text}</p>
            </header>
            {id === 'plan' && <PlanStep routes={routes} rec={rec} selectedId={selectedId} onSelect={pick} weight={weight} onWeight={changeWeight} reveal={auto && t > 4} />}
            {id === 'why' && <WhyStep route={routes[CHOSEN]} index={CHOSEN} time={time} onTime={changeTime} />}
            {id === 'start' && <StartStep t={t} score={Math.round(routes[CHOSEN].safety.score)} />}
            {id === 'live' && <LiveStep share={share} />}
            {id === 'off' && <OffStep metres={metres} />}
            {id === 'ok' && <div className="space-y-4" onClickCapture={() => setAuto(false)}><OkStep key={run} t={t} onSos={() => go(step + 1)} /></div>}
            {id === 'sos' && <SosStep t={t} />}
            {id === 'home' && <HomeStep arrived={share >= 1} />}
            {id === 'report' && <ReportStep t={t} before={routes[CHOSEN]} after={after} />}
            {id === 'help' && <HelpStep onReplay={() => { setAuto(true); go(0); }} />}
            {id === 'plan' && <Fine>{SCORE_DISCLAIMER} The streets and routes are real. The people, reports and ratings are made up.</Fine>}
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-line bg-white px-4 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
          <Button variant="secondary" onClick={() => { setAuto(false); go(step - 1); }} disabled={step === 0} aria-label="Previous step" className="w-14 !px-0"><ChevronLeft aria-hidden="true" className="size-6" /></Button>
          <Button variant="secondary" onClick={() => { if (!auto && t >= seconds) go(last ? 0 : step + 1); setAuto(!auto); }} icon={auto ? Pause : Play} className="flex-1">{auto ? 'Pause' : 'Play'}</Button>
          <Button onClick={() => { if (last) return navigate('/'); setAuto(false); go(step + 1); }} className="flex-1">{last ? 'Finish' : 'Next'}{!last && <ChevronRight aria-hidden="true" className="size-5" />}</Button>
        </div>
      </section>
    </div>
  );
}
const REPORTED = [demoNewReport];
