import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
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

  // Hidden on the public tracking page and on the active ride screen (which has its own SOS / Call 112 bar).
  if (!user || /^\/(track|trip)\//.test(location.pathname)) return null;
  const tabs = [
    { to: '/', label: 'Plan route', icon: '🧭', end: true },
    { to: '/ride', label: 'Ride', icon: '🛡️' },
    { to: '/report', label: 'Report', icon: '📍' },
    // Help hub also covers Helplines, Rights, Support, Safe places and Contacts (5 tabs max on a phone).
    { to: '/help', label: 'Help', icon: '🆘', also: /^\/(support|places|contacts)(\/|$)/ },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: '🗂️', badge: pending }] : []),
  ];
  return (
    <nav
      className="flex shrink-0 border-t border-slate-200 bg-white"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Main"
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `relative flex h-16 flex-1 flex-col items-center justify-center text-xs font-medium ${isActive || t.also?.test(location.pathname) ? 'text-indigo-700' : 'text-slate-500'}`
          }
        >
          <span className="text-xl" aria-hidden="true">{t.icon}</span>
          {t.label}
          {t.badge > 0 && (
            <span className="absolute right-[calc(50%-1.75rem)] top-1.5 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{t.badge}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
