import { describe, it, expect, beforeEach, vi } from 'vitest';
import { sosSmsText, smsHref, saveSosContacts, loadSosContacts, clearSosContacts } from '../src/lib/sosSms.js';

describe('sosSmsText', () => {
  const ts = new Date(2026, 11, 23, 22, 5).getTime();
  it('has the first name, map link, time of the location and tracking link', () => {
    const text = sosSmsText({ name: 'Asha Rao', position: { lat: 12.9352123, lng: 77.6245, ts }, trackUrl: 'https://x.test/track/abc' });
    expect(text).toContain('SOS from Asha!');
    expect(text).toContain('My location at 22:05: https://maps.google.com/?q=12.93521,77.62450');
    expect(text).toContain('https://x.test/track/abc');
    expect(text).toMatch(/^[\x20-\x7e\n]+$/); // plain characters keep the SMS short
  });
  it('says so when there is no location, and needs no name or ride', () => {
    expect(sosSmsText()).toBe('SOS! I need help. Please call me now.\nMy location is not available.');
  });
});

describe('smsHref', () => {
  it('uses the right separator on Android and iPhone and encodes the text', () => {
    expect(smsHref('+91 98765-43210', 'a b&c', 'Android')).toBe('sms:+919876543210?body=a%20b%26c');
    expect(smsHref('9876543210', 'hi', 'iPhone')).toBe('sms:9876543210&body=hi');
    expect(smsHref('', 'hi', 'Android')).toBe('sms:?body=hi');
  });
});

describe('contacts kept on the phone', () => {
  beforeEach(() => {
    const m = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) });
  });
  it('keeps only name and number, only for the same user', () => {
    saveSosContacts('u1', [{ id: 1, name: 'Amma', phone: '98', link_code: 'secret' }, { id: 2, name: 'No phone', phone: null }]);
    expect(loadSosContacts('u1')).toEqual([{ id: 1, name: 'Amma', phone: '98' }]);
    expect(loadSosContacts('u2')).toEqual([]);
    expect(loadSosContacts(undefined)).toEqual([]);
    clearSosContacts();
    expect(loadSosContacts('u1')).toEqual([]);
  });
  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => saveSosContacts('u1', [])).not.toThrow();
    expect(loadSosContacts('u1')).toEqual([]);
  });
});
