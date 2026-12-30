import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { BackLink, HelpPage, PageTitle } from '../components/HelpParts.jsx';
import { SCORE_DISCLAIMER } from '../lib/config.js';

function Section({ title, children }) {
  return (
    <section className="px-5 py-4">
      <h2 className="mb-1.5 font-bold">{title}</h2>
      <div className="space-y-2 text-[0.95rem] leading-relaxed text-ink/80">{children}</div>
    </section>
  );
}

// Plain-language privacy note (Phase 7). Public, so it can be read before registering.
export default function Privacy() {
  const { user } = useAuth();
  return (
    <HelpPage>
      <BackLink to={user ? '/profile' : '/help'} label={user ? 'Profile' : 'Help'} />
      <PageTitle intro="What ARGUS stores, why, and who can see it. ARGUS is a student project; it does not sell or share data and shows no ads.">Privacy</PageTitle>
      <div className="divide-y divide-line -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x">

      <Section title="Your account">
        <p>Your name, email and password (the password is stored only as a secure hash by our login provider, Supabase). Your name is used in alerts to your trusted contacts.</p>
      </Section>

      <Section title="Location">
        <ul className="list-disc space-y-1 pl-5">
          <li>Only <b>during a ride you started</b> (sent every 20 seconds so your contacts can follow it), or <b>once</b> when you tap a location button to set your start, drop a pin or find places nearby.</li>
          <li>Never in the background when no ride is on.</li>
          <li><b>Trips are deleted automatically after 7 days</b>, with their route, locations and number-plate photo.</li>
          <li>The public tracking link shows your location only while the ride is on; after it ends, it shows no location.</li>
        </ul>
      </Section>

      <Section title="Reports, photos and ratings">
        <ul className="list-disc space-y-1 pl-5">
          <li>Reports describe a place, not a person. A moderator checks each one before anyone else can see it.</li>
          <li>Other users never see your name or email on a report, rating or place.</li>
          <li>Photos are shrunk and their location data (EXIF) is removed in your phone before upload.</li>
          <li>Your safe-place ratings and comments are visible only to you and moderators; others see the average.</li>
        </ul>
      </Section>

      <Section title="Trusted contacts">
        <p>Their name, relation and phone number, visible only to you. When a contact links Telegram, we store their Telegram chat id so the bot can message them. They can stop anytime by sending /stop to the bot.</p>
        <p>Names and phone numbers are also kept on your phone, so the SOS text message works without internet. They are removed when you log out.</p>
      </Section>

      <Section title="Who else is involved">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Supabase</b> (database, login, photo storage) and <b>Vercel</b> (hosting).</li>
          <li><b>OpenRouteService</b> gets the start and end points of a route search; <b>TomTom</b> gets the shape of the suggested routes and the departure time when you choose Drive (to add traffic); <b>OpenFreeMap</b> delivers the map pictures of the 3D view, so it sees which area you look at; <b>OpenStreetMap / Nominatim</b> get the pins you set on the planner map (to show their address), and place names that ARGUS's own list on your phone cannot find.</li>
          <li><b>Telegram</b> delivers alerts to your contacts.</li>
        </ul>
      </Section>

      <Section title="Safety scores">
        <p>{SCORE_DISCLAIMER} ARGUS never contacts the police for you; use Call 112 in an emergency.</p>
      </Section>

      <Section title="Deleting your account">
        <p>
          In <Link to="/profile" className="font-semibold text-brand-700 underline">Profile</Link> you can delete your account at any time. This permanently removes your
          login, profile, trips, contacts, ratings and all your photos. Reports and places you added stay on the map <b>without any link to you</b>, because other people rely on them for safety.
        </p>
      </Section>
      </div>
    </HelpPage>
  );
}
