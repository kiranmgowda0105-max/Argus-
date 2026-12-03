// Minimal reader for OpenStreetMap `opening_hours` tags, enough for the common forms:
//   "24/7"   "Mo-Su 09:00-23:00"   "Mo-Fr 10:00-20:00; Sa 10:00-14:00; Su off"
//   "09:00-13:00,16:00-21:00"   "Mo-Sa 18:00-02:00" (past midnight)   "Mo-Su 00:00-24:00"
// isOpenAt(tag, date) → true (open), false (closed) or null (missing / too complex to read).
// Later rules override earlier ones for the same day, as in the OSM spec.

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseDays(spec) {
  const set = new Set();
  for (const part of spec.split(',')) {
    const m = part.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    const a = DAYS.indexOf(m[1]);
    const b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) {
      set.add(d);
      if (d === b) break;
    }
  }
  return set;
}

function parseTimes(spec) {
  const ranges = [];
  for (const part of spec.split(',')) {
    const m = part.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\+?$/);
    if (!m) return null;
    const start = Number(m[1]) * 60 + Number(m[2]);
    const end = Number(m[3]) * 60 + Number(m[4]);
    if (start > 24 * 60 || end > 48 * 60) return null;
    ranges.push([start, end]);
  }
  return ranges;
}

// Returns [{ days: Set, ranges: [[startMin, endMin]] | [] (closed) }] or null.
export function parseOpeningHours(tag) {
  if (typeof tag !== 'string') return null;
  const text = tag.trim();
  if (!text) return null;
  if (text === '24/7') return [{ days: new Set([0, 1, 2, 3, 4, 5, 6]), ranges: [[0, 24 * 60]] }];
  const rules = [];
  for (const raw of text.split(';')) {
    const rule = raw.trim();
    if (!rule) continue;
    if (/^PH\b/.test(rule)) continue; // public holidays: ignore
    const m = rule.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)[A-Za-z,\-]*)?\s*(.*)$/);
    const days = m[1] ? parseDays(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const rest = m[2].trim();
    let ranges;
    if (/^(off|closed)$/i.test(rest)) ranges = [];
    else if (rest === '24/7' || rest === '00:00-24:00') ranges = [[0, 24 * 60]];
    else ranges = parseTimes(rest.replace(/\s+/g, ''));
    if (!ranges) return null;
    rules.push({ days, ranges });
  }
  return rules.length ? rules : null;
}

// Ranges in effect for a weekday (the last rule mentioning that day wins).
function rangesFor(rules, day) {
  let found = null;
  for (const r of rules) if (r.days.has(day)) found = r.ranges;
  return found;
}

export function isOpenAt(tag, date = new Date()) {
  const rules = parseOpeningHours(tag);
  if (!rules) return null;
  const day = date.getDay();
  const minute = date.getHours() * 60 + date.getMinutes();

  const today = rangesFor(rules, day);
  if (today) {
    for (const [s, e] of today) {
      const end = e <= s ? 24 * 60 : Math.min(e, 24 * 60); // overnight ranges: today's part ends at midnight
      if (minute >= s && minute < end) return true;
    }
  }
  // Yesterday's ranges that run past midnight (e.g. 18:00-02:00 or 20:00-26:00).
  const yesterday = rangesFor(rules, (day + 6) % 7);
  if (yesterday) {
    for (const [s, e] of yesterday) {
      const spill = e <= s ? e : e > 24 * 60 ? e - 24 * 60 : 0;
      if (minute < spill) return true;
    }
  }
  return false;
}
