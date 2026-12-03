import { describe, it, expect } from 'vitest';
import { isOpenAt, parseOpeningHours } from '../src/lib/openingHours.js';

// 29 Nov 2026 is a Sunday; 30 Nov a Monday; 4 Dec a Friday; 5 Dec a Saturday.
const t = (day, h, m = 0) => new Date(2026, 10, day, h, m);
const SUN = 29, MON = 30, FRI = 34, SAT = 35; // Date rolls 34 → 4 Dec, 35 → 5 Dec

describe('opening_hours reader', () => {
  it('24/7 is always open', () => {
    expect(isOpenAt('24/7', t(SUN, 3))).toBe(true);
  });
  it('simple daily hours', () => {
    expect(isOpenAt('Mo-Su 09:00-23:00', t(MON, 22, 59))).toBe(true);
    expect(isOpenAt('Mo-Su 09:00-23:00', t(MON, 23, 0))).toBe(false);
    expect(isOpenAt('09:00-21:00', t(SUN, 8, 59))).toBe(false);
  });
  it('different days and "off"', () => {
    const oh = 'Mo-Fr 10:00-20:00; Sa 10:00-14:00; Su off';
    expect(isOpenAt(oh, t(MON, 12))).toBe(true);
    expect(isOpenAt(oh, t(SAT, 15))).toBe(false);
    expect(isOpenAt(oh, t(SUN, 12))).toBe(false);
  });
  it('split hours', () => {
    expect(isOpenAt('Mo-Su 09:00-13:00,16:00-21:00', t(MON, 14))).toBe(false);
    expect(isOpenAt('Mo-Su 09:00-13:00,16:00-21:00', t(MON, 17))).toBe(true);
  });
  it('hours past midnight', () => {
    expect(isOpenAt('Fr 18:00-02:00', t(FRI, 23))).toBe(true);
    expect(isOpenAt('Fr 18:00-02:00', t(SAT, 1, 30))).toBe(true);
    expect(isOpenAt('Fr 18:00-02:00', t(SAT, 2, 30))).toBe(false);
    expect(isOpenAt('Mo-Su 20:00-26:00', t(MON, 1))).toBe(true);
  });
  it('00:00-24:00 is all day', () => {
    expect(isOpenAt('Mo-Su 00:00-24:00', t(MON, 23, 30))).toBe(true);
  });
  it('later rules override earlier ones', () => {
    expect(isOpenAt('Mo-Su 09:00-21:00; Su off', t(SUN, 12))).toBe(false);
  });
  it('returns null for missing or unreadable tags', () => {
    expect(isOpenAt(undefined, t(MON, 12))).toBe(null);
    expect(isOpenAt('sunrise-sunset', t(MON, 12))).toBe(null);
    expect(isOpenAt('Mo-Fr 09:00-17:00 "by appointment"', t(MON, 12))).toBe(null);
    expect(parseOpeningHours('')).toBe(null);
  });
});
