// Fast "is anything within X metres of this point?" checks for thousands of OSM places and roads.
// Coordinates are projected to a flat km grid (accurate enough inside one city), then bucketed
// into square cells so each check only looks at nearby cells instead of every item.

import { BENGALURU_CENTER } from './geo.js';

const KM_PER_DEG_LAT = 110.574;

export function makeProjector(lat0 = BENGALURU_CENTER[0]) {
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  return (lng, lat) => [lng * kx, lat * KM_PER_DEG_LAT];
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export class Grid {
  constructor(cellKm = 0.25) {
    this.cell = cellKm;
    this.cells = new Map();
    this.size = 0;
  }
  key(cx, cy) {
    return `${cx},${cy}`;
  }
  add(cx, cy, entry) {
    const k = this.key(cx, cy);
    let list = this.cells.get(k);
    if (!list) this.cells.set(k, (list = []));
    list.push(entry);
  }
  addPoint(x, y, item) {
    this.add(Math.floor(x / this.cell), Math.floor(y / this.cell), { x, y, item });
    this.size++;
  }
  addSegment(ax, ay, bx, by, item) {
    const entry = { ax, ay, bx, by, item };
    const x0 = Math.floor(Math.min(ax, bx) / this.cell), x1 = Math.floor(Math.max(ax, bx) / this.cell);
    const y0 = Math.floor(Math.min(ay, by) / this.cell), y1 = Math.floor(Math.max(ay, by) / this.cell);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) this.add(cx, cy, entry);
    this.size++;
  }
  // Calls fn(item) for every point/segment within r km of (x, y). Return true from fn to stop early.
  near(x, y, r, fn) {
    const span = Math.ceil(r / this.cell);
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let i = cx - span; i <= cx + span; i++) {
      for (let j = cy - span; j <= cy + span; j++) {
        const list = this.cells.get(this.key(i, j));
        if (!list) continue;
        for (const e of list) {
          const d = e.ax === undefined ? Math.hypot(x - e.x, y - e.y) : pointSegmentDistance(x, y, e.ax, e.ay, e.bx, e.by);
          if (d <= r && fn(e.item, d)) return true;
        }
      }
    }
    return false;
  }
  any(x, y, r, pred = () => true) {
    return this.near(x, y, r, (item) => pred(item));
  }
}

// points: [{ lat, lng, ... }]
export function pointGrid(points, project, cellKm) {
  const g = new Grid(cellKm);
  for (const p of points) {
    const [x, y] = project(p.lng, p.lat);
    g.addPoint(x, y, p);
  }
  return g;
}

// lines: [{ c: [[lng, lat], ...], ... }] — every consecutive pair becomes a segment.
export function lineGrid(lines, project, cellKm) {
  const g = new Grid(cellKm);
  for (const line of lines) {
    const pts = line.c.map(([lng, lat]) => project(lng, lat));
    for (let i = 1; i < pts.length; i++) g.addSegment(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], line);
  }
  return g;
}

// Points every `stepKm` along a [lng, lat] line (start and end included).
// Lines shorter than `shortKm` return only the start and end points (handbook 7.7).
export function sampleLine(coords, stepKm, shortKm, project) {
  const pts = coords.map(([lng, lat]) => project(lng, lat));
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d);
    total += d;
  }
  const first = pts[0], last = pts[pts.length - 1];
  if (total < shortKm) return [first, last];
  const out = [];
  let i = 0, acc = 0;
  for (let target = 0; target < total; target += stepKm) {
    while (i < seg.length - 1 && acc + seg[i] < target) acc += seg[i++];
    const t = seg[i] ? (target - acc) / seg[i] : 0;
    const a = pts[i], b = pts[i + 1];
    out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
  }
  out.push(last);
  return out;
}
