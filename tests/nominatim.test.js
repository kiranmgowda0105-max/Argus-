import { describe, it, expect } from 'vitest';
import { isArea } from '../src/lib/nominatim.js';

describe('isArea', () => {
  it('tells a neighbourhood from a building (Nominatim: south, north, west, east)', () => {
    expect(isArea(['12.92', '12.95', '77.60', '77.64'])).toBe(true);
    expect(isArea(['12.9350', '12.9355', '77.6240', '77.6246'])).toBe(false);
    expect(isArea(undefined)).toBe(false);
  });
});
