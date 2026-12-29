import { describe, it, expect } from 'vitest';
import { stillNeeded } from '../api/_lib/alerts.js';

const trip = (status, extra = {}) => ({ status, check_started_at: null, check_alert_sent: false, ...extra });
const open = { check_started_at: '2026-12-29T16:00:00Z', check_alert_sent: true };

describe('is a waiting alert still true?', () => {
  it('missed arrival: only until she arrives, cancels or extends the ride', () => {
    expect(stillNeeded('eta', trip('alerted'))).toBe(true);
    for (const s of ['active', 'reached', 'cancelled']) expect(stillNeeded('eta', trip(s))).toBe(false);
  });
  it('"Are you OK?": only while it is unanswered', () => {
    expect(stillNeeded('check', trip('active', open))).toBe(true);
    expect(stillNeeded('check', trip('active'))).toBe(false);
    expect(stillNeeded('check', trip('reached', open))).toBe(false);
  });
  it('SOS: during the ride, or without any ride', () => {
    expect(stillNeeded('sos', trip('active'))).toBe(true);
    expect(stillNeeded('sos', null)).toBe(true);
    expect(stillNeeded('sos', trip('reached'))).toBe(false);
  });
  it('"all OK" messages always go out', () => {
    expect(stillNeeded('update', trip('reached'))).toBe(true);
  });
});
