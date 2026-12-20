import { describe, it, expect } from 'vitest';
import { areaOf, weekStart, reportStats, csvCell, reportsToCsv, CSV_COLUMNS } from '../src/lib/stats.js';

const now = new Date('2026-12-20T12:00:00+05:30'); // a Sunday

describe('areaOf', () => {
  it('names the nearest area within 3 km, else Other', () => {
    expect(areaOf({ lat: 12.9352, lng: 77.6245 })).toBe('Koramangala');
    expect(areaOf({ lat: 12.972, lng: 77.64 })).toBe('Indiranagar');
    expect(areaOf({ lat: 13.25, lng: 77.4 })).toBe('Other');
  });
});

describe('reportStats', () => {
  const r = (over) => ({ category: 'lighting', status: 'approved', lat: 12.9352, lng: 77.6245, created_at: now.toISOString(), ...over });
  const stats = reportStats(
    [
      r({}),
      r({ category: 'harassment', status: 'pending' }),
      r({ status: 'rejected' }),
      r({ created_at: new Date(now.getTime() - 7 * 864e5).toISOString(), lat: 13.25, lng: 77.4 }),
      r({ created_at: new Date(now.getTime() - 200 * 864e5).toISOString() }),
    ],
    { now, weeks: 12 }
  );

  it('counts statuses including rejected', () => {
    expect(stats.total).toBe(5);
    expect(stats.byStatus).toEqual({ pending: 1, approved: 3, rejected: 1 });
  });

  it('leaves rejected reports out of the charts', () => {
    expect(stats.byCategory.lighting).toBe(3);
    expect(stats.byCategory.harassment).toBe(1);
    expect(stats.byCategory.cctv).toBe(0);
  });

  it('groups by area with Other last', () => {
    expect(stats.byArea).toEqual([['Koramangala', 3], ['Other', 1]]);
  });

  it('has 12 Monday-starting weeks; older reports fall outside', () => {
    expect(stats.byWeek).toHaveLength(12);
    const last = stats.byWeek.at(-1);
    expect(last[0]).toBe('2026-12-14');
    expect(last[1]).toBe(2);
    expect(stats.byWeek.at(-2)[1]).toBe(1);
    expect(stats.byWeek.reduce((s, [, n]) => s + n, 0)).toBe(3);
    expect(weekStart(now).getDay()).toBe(1);
  });
});

describe('CSV export', () => {
  it('escapes quotes, commas and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe('');
  });

  it('blocks spreadsheet formulas in text but keeps numbers', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+91 call')).toBe("'+91 call");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(-12.5)).toBe('-12.5');
  });

  it('exports a header and one row per report, without user ids', () => {
    const csv = reportsToCsv([{ id: 'x', created_by: 'secret-user', created_at: '2026-12-01T00:00:00Z', category: 'cctv', severity: 2, status: 'approved', confirm_count: 1, lat: 12.97, lng: 77.6, comment: 'ok', photo_url: null, is_sample: false }]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(2);
    expect(csv).not.toMatch(/secret-user/);
    expect(lines[1]).toBe('2026-12-01T00:00:00Z,cctv,2,approved,1,12.97,77.6,MG Road,ok,no,no');
  });
});
