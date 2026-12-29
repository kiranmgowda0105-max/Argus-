import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { packLights, unpackLights } from '../src/lib/streetlights.js';
import { tileKey } from '../src/lib/tiles.js';
import tiles from '../src/data/streetlightTiles.json';

describe('street light files', () => {
  it('positions survive packing to within about 1 m', () => {
    const p = [77.51234, 12.96789];
    const key = tileKey(p[1], p[0]);
    const [[lng, lat]] = unpackLights(key, packLights(key, [p]));
    expect(lng).toBeCloseTo(p[0], 5);
    expect(lat).toBeCloseTo(p[1], 5);
  });
  it('every listed tile has a file, and its lights lie inside that tile', () => {
    expect(tiles.length).toBeGreaterThan(0);
    for (const key of tiles) {
      const packed = JSON.parse(fs.readFileSync(`public/streetlights/${key.replace(':', '_')}.json`, 'utf8'));
      expect(packed.length % 2).toBe(0);
      expect(packed.length).toBeGreaterThan(0);
      expect(packed.every((v) => v >= 0 && v <= 5000)).toBe(true);
    }
  });
});
