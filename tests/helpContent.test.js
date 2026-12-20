import { describe, it, expect } from 'vitest';
import { parseInline, parseMarkdown, safeHref, markdownLinks } from '../src/lib/markdown.js';
import { RIGHTS, HELPLINES, WHAT_TO_DO } from '../src/lib/helpContent.js';
import { nearbyServices, telHref } from '../src/lib/support.js';
import { tilesAround } from '../src/lib/tiles.js';
import { contactInfo } from '../api/_lib/overpass.js';

// Official government domains every number and legal page must cite.
const OFFICIAL = /^https:\/\/([a-z0-9-]+\.)*(gov\.in|nic\.in)(\/|$)/i;

describe('markdown reader', () => {
  it('keeps https and in-app links, drops anything else', () => {
    expect(safeHref('https://indiacode.gov.in/act/x')).toBe('https://indiacode.gov.in/act/x');
    expect(safeHref('/help/rights/fir')).toBe('/help/rights/fir');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('http://example.com')).toBeNull();
    expect(parseInline('[x](javascript:alert(1))')).toEqual([{ text: 'x' }, { text: ')' }]);
  });

  it('parses bold, links, headings and both list types', () => {
    expect(parseInline('Call **112** or see [NALSA](https://nalsa.gov.in/).')).toEqual([
      { text: 'Call ' }, { b: '112' }, { text: ' or see ' }, { a: 'NALSA', href: 'https://nalsa.gov.in/' }, { text: '.' },
    ]);
    const blocks = parseMarkdown('# T\n\nPara one\nline two\n\n- a\n- b\n\n1. x\n2. y\n## H');
    expect(blocks.map((b) => b.type)).toEqual(['h1', 'p', 'ul', 'ol', 'h2']);
    expect(blocks[1].inline).toEqual([{ text: 'Para one line two' }]);
    expect(blocks[2].items).toHaveLength(2);
  });

  it('never produces raw HTML', () => {
    const blocks = parseMarkdown('<script>alert(1)</script>');
    expect(blocks).toEqual([{ type: 'p', inline: [{ text: '<script>alert(1)</script>' }] }]);
  });
});

describe('rights pages', () => {
  it('has the four topics, each with a title and an official-sources section', () => {
    expect(RIGHTS.map((r) => r.slug)).toEqual(['fir', 'zero-fir', 'posh', 'cyber-harassment']);
    for (const r of RIGHTS) {
      expect(r.title, r.slug).toBeTruthy();
      expect(r.source, r.slug).toMatch(/## Official sources/);
      const links = markdownLinks(r.source);
      expect(links.length, r.slug).toBeGreaterThan(0);
      for (const l of links) expect(l.href, `${r.slug}: ${l.href}`).toMatch(OFFICIAL);
    }
  });

  it('uses the 2024 law names, never old section references', () => {
    for (const r of RIGHTS) {
      expect(r.source).not.toMatch(/\b(IPC|CrPC|Cr\.P\.C)\s*(section|s\.|§)/i);
      expect(r.source).not.toMatch(/section\s+\d+[A-Z]?\s*(of the\s*)?(IPC|CrPC|Indian Penal Code|Code of Criminal Procedure|Evidence Act)/i);
      // Old names may only appear in "replaced the old …" sentences.
      for (const m of r.source.matchAll(/\b(IPC|CrPC|Evidence Act)\b/g)) {
        expect(r.source.slice(Math.max(0, m.index - 30), m.index)).toMatch(/replaced the old/);
      }
    }
    expect(RIGHTS.find((r) => r.slug === 'fir').source).toMatch(/BNSS/);
    expect(RIGHTS.find((r) => r.slug === 'cyber-harassment').source).toMatch(/BNS section 78/);
  });
});

describe('helplines', () => {
  it('every number is short-dialable digits with an official source', () => {
    for (const h of HELPLINES) {
      expect(h.number, h.id).toMatch(/^\d{3,5}$/);
      expect(h.source, h.id).toMatch(OFFICIAL);
      expect(h.name && h.purpose && h.hours && h.sourceName, h.id).toBeTruthy();
    }
  });

  it('112 is first and marked as the emergency number', () => {
    expect(HELPLINES[0]).toMatchObject({ number: '112', emergency: true });
  });

  it('what-to-do flows have steps, valid actions and in-app links that exist', () => {
    const appPaths = new Set(['/ride', '/support', ...RIGHTS.map((r) => `/help/rights/${r.slug}`)]);
    for (const f of WHAT_TO_DO) {
      expect(f.steps.length, f.id).toBeGreaterThanOrEqual(3);
      for (const a of f.actions) {
        if (a.type === 'call') expect(a.number).toMatch(/^\d{3,5}$/);
        else if (a.type === 'url') expect(a.href).toMatch(OFFICIAL);
        else expect(appPaths.has(a.to), `${f.id} → ${a.to}`).toBe(true);
      }
    }
  });
});

describe('support directory', () => {
  const data = {
    police: [{ id: 'p1', name: 'Near police', lat: 12.9716, lng: 77.5956 }, { id: 'p2', name: 'Far police', lat: 13.1, lng: 77.6 }],
    hospital: [{ id: 'h1', name: 'Hospital', lat: 12.975, lng: 77.5946 }],
    ngo: [],
  };
  const centre = { lat: 12.9716, lng: 77.5946 };

  it('keeps places within the radius, nearest first, with type and distance', () => {
    const out = nearbyServices(data, centre, { radiusKm: 3 });
    expect(out.map((p) => p.id)).toEqual(['p1', 'h1']);
    expect(out[0].type).toBe('police');
    expect(out[0].km).toBeLessThan(0.2);
  });

  it('filters by type', () => {
    expect(nearbyServices(data, centre, { types: ['hospital'] }).map((p) => p.id)).toEqual(['h1']);
  });

  it('tilesAround covers the radius with at most 4 tiles (one /api/osm request)', () => {
    const keys = tilesAround(12.9716, 77.5946, 3);
    expect(keys.length).toBeGreaterThanOrEqual(1);
    expect(keys.length).toBeLessThanOrEqual(4);
  });

  it('reads phone and address from OSM tags and makes safe tel: links', () => {
    expect(contactInfo({ phone: '+91 80 2294 3225; 100', 'addr:street': 'MG Road' })).toEqual({ phone: '+91 80 2294 3225', addr: 'MG Road' });
    expect(contactInfo({ phone: 'call us!' })).toEqual({});
    expect(telHref('+91 80 2294-3225')).toBe('tel:+918022943225');
  });
});
