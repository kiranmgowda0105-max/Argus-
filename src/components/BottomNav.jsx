import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Route, ShieldCheck, MapPinPlus, LifeBuoy, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { countPendingReports } from '../lib/reports.js';
import { countPendingPlaces } from '../lib/places.js';

// Bottom tab bar: big tap targets, always reachable with one thumb on a phone.
export default function BottomNav() {
  const { user, isAdmin } = useAuth();
  const location = useLocation();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (isAdmin) Promise.all([countPendingReports(), countPendingPlaces()]).then(([r, p]) => setPending(r + p));
  }, [isAdmin, location.pathname]);

  // Hidden on the public tracking page, in the simulation (own controls) and on the active ride screen (which has its own SOS / Call 112 bar).
  if (!user || /^\/(track|trip|demo)(\/|$)/.test(location.pathname)) return null;
  const tabs = [
    { to: '/', label: 'Plan', Icon: Route, end: true },
    { to: '/ride', label: 'Ride', Icon: ShieldCheck, also: /^\/ride\// },
    { to: '/report', label: 'Report', Icon: MapPinPlus },
    // Help also covers Helplines, Rights, Support, Safe places and Contacts (5 tabs max on a phone).
    { to: '/help', label: 'Help', Icon: LifeBuoy, also: /^\/(support|places|contacts|privacy)(\/|$)/ },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', Icon: ClipboardCheck, badge: pending }] : []),
  ];
  return (
    <nav className="shrink-0 border-t border-line bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} aria-label="Main">
      <div className="mx-auto flex max-w-xl">
        {tabs.map((t) => {
          const active = (isActive) => isActive || t.also?.test(location.pathname);
          return (
            <NavLink key={t.to} to={t.to} end={t.end} className="relative flex h-16 flex-1 flex-col items-center justify-center gap-1">
              {({ isActive }) => (
                <>
                  <span
                    className={`absolute inset-x-3 top-0 h-[3px] rounded-b-sm transition-colors ${active(isActive) ? 'bg-ink' : 'bg-transparent'}`}
                    aria-hidden="true"
                  />
                  <t.Icon aria-hidden="true" className={`size-[22px] ${active(isActive) ? 'text-ink' : 'text-ink/45'}`} strokeWidth={active(isActive) ? 2.4 : 1.9} />
                  <span className={`text-xs ${active(isActive) ? 'font-bold text-ink' : 'font-medium text-ink/55'}`}>{t.label}</span>
                  {t.badge > 0 && (
                    <span className="num absolute left-[calc(50%+0.4rem)] top-2 min-w-5 rounded-full bg-risk px-1.5 text-center text-[11px] font-bold leading-5 text-white" aria-label={`${t.badge} waiting`}>
                      {t.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
