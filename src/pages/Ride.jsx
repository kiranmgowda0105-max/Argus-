// Ride Mode home (bottom tab "Ride"): goes straight to the ongoing ride, otherwise explains the steps.
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { fetchOngoingTrip, fetchRecentTrips } from '../lib/trips.js';
import { listContacts, isLinked } from '../lib/contacts.js';
import { formatDateTime } from '../lib/format.js';
import { BellRing, Check, Clock, Radio, Siren } from 'lucide-react';
import { Card, List, ListRow, Page, PageHeader, SectionTitle, Spinner } from '../components/ui.jsx';
import { RIDE_ICONS, iconFor } from '../components/icons.js';

const STATUS = {
  reached: ['Reached', 'bg-safe-soft text-safe'],
  cancelled: ['Ended', 'bg-mist text-ink/70'],
  alerted: ['Alerted', 'bg-risk-soft text-risk'],
  active: ['Active', 'bg-brand-100 text-brand-800'],
};

function Step({ n, done, title, children }) {
  return (
    <li className="flex gap-3 pb-5 last:pb-0">
      <span className={`signage flex w-8 shrink-0 justify-center pt-0.5 text-[2rem] ${done ? 'text-safe' : 'text-brand-700'}`}>
        {done ? <Check aria-label="Done" className="size-7" strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="font-bold">{title}</p>
        <div className="mt-0.5 text-sm leading-relaxed text-ink/70">{children}</div>
      </div>
    </li>
  );
}

export default function Ride() {
  const [ongoing, setOngoing] = useState(undefined);
  const [trips, setTrips] = useState([]);
  const [linked, setLinked] = useState(null);

  useEffect(() => {
    fetchOngoingTrip().then((t) => setOngoing(t ?? null)).catch(() => setOngoing(null));
    fetchRecentTrips().then(setTrips).catch(() => {});
    listContacts().then((c) => setLinked(c.filter(isLinked).length)).catch(() => setLinked(0));
  }, []);

  if (ongoing === undefined) return <Page><Spinner /></Page>;
  if (ongoing) return <Navigate to={`/trip/${ongoing.id}`} replace />;

  return (
    <Page>
      <PageHeader
        title="Ride Mode"
        intro="For cabs, autos, bike taxis or walking. Your family can follow the ride live and is alerted if something seems wrong."
      />

      <Card>
        <ol>
          <Step n={1} done={linked > 0} title="Add trusted contacts">
            {linked > 0 ? `${linked} contact${linked > 1 ? 's' : ''} linked on Telegram. ` : 'Parents or guardians link once through Telegram. '}
            <Link to="/contacts" className="font-semibold text-brand-700 underline">
              {linked > 0 ? 'Manage contacts' : 'Add contacts'}
            </Link>
          </Step>
          <Step n={2} title="Plan your route">
            Pick the route you want the driver to follow.{' '}
            <Link to="/" className="font-semibold text-brand-700 underline">
              Plan a route
            </Link>
          </Step>
          <Step n={3} title="Start the ride">
            Tap <b className="text-ink">Start Ride Mode</b> under the routes, then add the vehicle number and your expected arrival time.
          </Step>
        </ol>
      </Card>

      <section className="space-y-2">
        <SectionTitle>During the ride, ARGUS</SectionTitle>
        <List>
          <ListRow icon={Radio} title="Shares your live location" subtitle="With your contacts every 20 seconds, only while the ride is on." />
          <ListRow
            icon={BellRing}
            title="Asks “Are you OK?”"
            subtitle="If the ride goes more than 300 m off all suggested routes, or stops for 5+ minutes away from your destination. No answer in 2 minutes alerts your contacts."
          />
          <ListRow icon={Clock} title="Watches your arrival time" subtitle="Your contacts are alerted if you don't tap “Reached safely” in time." />
          <ListRow icon={Siren} iconClass="text-signal" title="Keeps SOS and Call 112 on screen" subtitle="At all times during the ride." />
        </List>
      </section>

      {trips.length > 0 && (
        <section className="space-y-2">
          <SectionTitle aside={<span className="text-xs text-ink/55">Deleted after 7 days</span>}>Recent rides</SectionTitle>
          <List>
            {trips.map((t) => {
              const [label, cls] = STATUS[t.status] ?? [t.status, 'bg-mist text-ink/70'];
              return (
                <ListRow
                  key={t.id}
                  to={`/trip/${t.id}`}
                  icon={iconFor(RIDE_ICONS, t.ride_type)}
                  title={<span className="block truncate">{t.dest_name}</span>}
                  subtitle={formatDateTime(t.started_at)}
                  trailing={<span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>}
                />
              );
            })}
          </List>
        </section>
      )}
    </Page>
  );
}
