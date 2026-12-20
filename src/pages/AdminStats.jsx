import { useEffect, useMemo, useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { SampleBadge } from '../components/Badges.jsx';
import { CATEGORY_LABELS, CATEGORY_COLORS } from '../lib/config.js';
import { fetchAllReportsForAdmin } from '../lib/reports.js';
import { countPendingPlaces } from '../lib/places.js';
import { reportStats, reportsToCsv } from '../lib/stats.js';
import { BarChart3, Download, Star } from 'lucide-react';
import { Button, Empty, Fine, List, ListRow, Notice, Page, PageHeader, Spinner } from '../components/ui.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);
ChartJS.defaults.font.family = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif';
ChartJS.defaults.font.size = 12;
ChartJS.defaults.color = 'rgba(20, 35, 43, 0.65)';
ChartJS.defaults.borderColor = '#e3ebea';

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
  elements: { bar: { borderRadius: 6 } },
};

function Tile({ label, value, tone = 'text-ink' }) {
  return (
    <div className="bg-white px-4 py-3">
      <p className={`signage text-[2.75rem] ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-ink/60">{label}</p>
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <section className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
      <h2 className="mb-3 font-bold">{title}</h2>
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
    <Page wide>
      <PageHeader title="Statistics" back="/admin" backLabel="Moderation" action={includeSample ? <SampleBadge className="mt-2" /> : null} />

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md bg-white px-4">
        <input type="checkbox" checked={includeSample} onChange={(e) => setIncludeSample(e.target.checked)} className="size-5 accent-brand-700" />
        <span className="font-medium">Include sample data</span>
      </label>

      {error && <Notice tone="error">{error}</Notice>}
      {!stats && <Spinner />}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-line sm:grid-cols-4">
            <Tile label="Reports in total" value={stats.total} />
            <Tile label="Waiting for review" value={stats.byStatus.pending} tone="text-caution" />
            <Tile label="Approved" value={stats.byStatus.approved} tone="text-safe" />
            <Tile label="Rejected" value={stats.byStatus.rejected} tone="text-risk" />
          </div>
          <List>
            <ListRow
              to="/admin?tab=places"
              icon={Star}
              title={`${pendingPlaces} safe place${pendingPlaces === 1 ? '' : 's'} waiting for review`}
            />
          </List>

          {stats.total === 0 ? (
            <Empty icon={BarChart3} title={`No ${includeSample ? '' : 'real '}reports yet`}>
              {!includeSample && 'Tick "Include sample data" to see the demo data.'}
            </Empty>
          ) : (
            <>
              <ChartCard title="Reports by category">
                <Bar
                  options={baseOptions}
                  data={{
                    labels: Object.keys(stats.byCategory).map((c) => CATEGORY_LABELS[c] ?? c),
                    datasets: [{ data: Object.values(stats.byCategory), backgroundColor: Object.keys(stats.byCategory).map((c) => CATEGORY_COLORS[c] ?? '#6b7c83') }],
                  }}
                />
              </ChartCard>
              <ChartCard title="Reports by area">
                <Bar
                  options={{ ...baseOptions, indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } } }}
                  data={{ labels: stats.byArea.map(([a]) => a), datasets: [{ data: stats.byArea.map(([, n]) => n), backgroundColor: '#0e6b73' }] }}
                />
              </ChartCard>
              <ChartCard title="Reports per week, last 12 weeks">
                <Line
                  options={baseOptions}
                  data={{
                    labels: stats.byWeek.map(([d]) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })),
                    datasets: [{ data: stats.byWeek.map(([, n]) => n), borderColor: '#0e6b73', backgroundColor: '#0e6b73', tension: 0.25, pointRadius: 3 }],
                  }}
                />
              </ChartCard>
              <Fine className="px-1">Charts leave out rejected reports. Area = nearest named area within 3 km, else "Other". Weeks start on Monday.</Fine>
            </>
          )}

          <div className="space-y-2">
            <Button block onClick={() => downloadCsv(reports, includeSample)} disabled={!reports?.length} icon={Download}>
              Download reports (CSV)
            </Button>
            <Fine className="px-1">
              All statuses{includeSample ? ', including sample data' : ', real reports only'}. No user ids are exported. Keep the file private.
            </Fine>
          </div>
        </>
      )}
    </Page>
  );
}
