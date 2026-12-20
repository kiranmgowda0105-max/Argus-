import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { SampleBadge } from '../components/Badges.jsx';
import { CATEGORY_LABELS, CATEGORY_COLORS } from '../lib/config.js';
import { fetchAllReportsForAdmin } from '../lib/reports.js';
import { countPendingPlaces } from '../lib/places.js';
import { reportStats, reportsToCsv } from '../lib/stats.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
};

function Tile({ label, value, tone = 'slate' }) {
  const tones = { slate: 'text-slate-900', amber: 'text-amber-700', green: 'text-green-700', red: 'text-red-700' };
  return (
    <div className="rounded-xl bg-white p-3 shadow-sm">
      <p className={`text-2xl font-bold ${tones[tone]}`}>{value}</p>
      <p className="text-xs text-slate-600">{label}</p>
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="h-56">{children}</div>
    </section>
  );
}

function downloadCsv(reports, includeSample) {
  const blob = new Blob([reportsToCsv(reports)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `argus-reports-${includeSample ? 'with-sample-' : ''}${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Admin statistics (Phase 7): reports by status, category, area and week, plus CSV export.
// Data comes straight from the reports table; RLS lets only admins read every report.
export default function AdminStats() {
  const [includeSample, setIncludeSample] = useState(false);
  const [reports, setReports] = useState(null);
  const [pendingPlaces, setPendingPlaces] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setReports(null);
    Promise.all([fetchAllReportsForAdmin({ includeSample }), countPendingPlaces()])
      .then(([r, p]) => !cancelled && (setReports(r), setPendingPlaces(p)))
      .catch((err) => !cancelled && (setError(err.message), setReports([])));
    return () => {
      cancelled = true;
    };
  }, [includeSample]);

  const stats = useMemo(() => (reports ? reportStats(reports) : null), [reports]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-4 p-4 pb-8">
        <Link to="/admin" className="inline-flex h-10 items-center font-semibold text-indigo-700">← Moderation</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">Statistics</h1>
          {includeSample && <SampleBadge />}
        </div>

        <label className="flex min-h-12 items-center gap-3 rounded-xl bg-white px-4 shadow-sm">
          <input type="checkbox" checked={includeSample} onChange={(e) => setIncludeSample(e.target.checked)} className="h-5 w-5" />
          <span>Include sample data</span>
        </label>

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!stats && <p className="text-slate-500">Loading…</p>}

        {stats && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Tile label="Reports in total" value={stats.total} />
              <Tile label="Pending reports" value={stats.byStatus.pending} tone="amber" />
              <Tile label="Approved" value={stats.byStatus.approved} tone="green" />
              <Tile label="Rejected" value={stats.byStatus.rejected} tone="red" />
            </div>
            <Link to="/admin?tab=places" className="block rounded-xl bg-white p-3 text-sm shadow-sm">
              <b>{pendingPlaces}</b> safe place{pendingPlaces === 1 ? '' : 's'} waiting for review →
            </Link>

            {stats.total === 0 ? (
              <p className="rounded-xl bg-white p-6 text-center text-slate-600 shadow-sm">
                No {includeSample ? '' : 'real '}reports yet.{!includeSample && ' Tick "Include sample data" to see the demo data.'}
              </p>
            ) : (
              <>
                <ChartCard title="Reports by category">
                  <Bar
                    options={baseOptions}
                    data={{
                      labels: Object.keys(stats.byCategory).map((c) => CATEGORY_LABELS[c] ?? c),
                      datasets: [{ data: Object.values(stats.byCategory), backgroundColor: Object.keys(stats.byCategory).map((c) => CATEGORY_COLORS[c] ?? '#64748b') }],
                    }}
                  />
                </ChartCard>
                <ChartCard title="Reports by area">
                  <Bar
                    options={{ ...baseOptions, indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } }}
                    data={{ labels: stats.byArea.map(([a]) => a), datasets: [{ data: stats.byArea.map(([, n]) => n), backgroundColor: '#4338ca' }] }}
                  />
                </ChartCard>
                <ChartCard title="Reports per week (last 12 weeks)">
                  <Line
                    options={baseOptions}
                    data={{
                      labels: stats.byWeek.map(([d]) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })),
                      datasets: [{ data: stats.byWeek.map(([, n]) => n), borderColor: '#4338ca', backgroundColor: '#4338ca', tension: 0.2 }],
                    }}
                  />
                </ChartCard>
                <p className="text-xs text-slate-500">
                  Charts leave out rejected reports. Area = nearest named area within 3 km, else "Other". Weeks start on Monday.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={() => downloadCsv(reports, includeSample)}
              disabled={!reports?.length}
              className="h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-50"
            >
              ⬇ Download reports (CSV)
            </button>
            <p className="text-xs text-slate-500">
              All statuses{includeSample ? ', including sample data' : ', real reports only'}. No user ids are exported. Keep the file private.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
