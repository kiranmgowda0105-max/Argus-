import { describe, it, expect } from 'vitest';
import { bearingTo, routePath, turnTowards } from '../src/lib/routeCamera.js';

describe('3D view camera', () => {
  it('directions: north, east, south, west', () => {
    const o = [77.6, 12.95];
    expect(bearingTo(o, [77.6, 12.96])).toBeCloseTo(0, 1);
    expect(bearingTo(o, [77.61, 12.95])).toBeCloseTo(90, 1);
    expect(bearingTo(o, [77.6, 12.94])).toBeCloseTo(180, 1);
    expect(bearingTo(o, [77.59, 12.95])).toBeCloseTo(270, 1);
  });
  it('turns the short way, also across north', () => {
    expect(turnTowards(350, 10, 0.5)).toBeCloseTo(360);
    expect(turnTowards(10, 350, 0.5)).toBeCloseTo(0);
    expect(turnTowards(90, 180, 1)).toBeCloseTo(180);
  });
  it('moves along the line and stays on its ends', () => {
    const c = [[77.6, 12.95], [77.6, 12.96], [77.61, 12.96]];
    const p = routePath(c);
    expect(p.totalKm).toBeCloseTo(2.196, 1);
    expect(p.at(-1)).toEqual(c[0]);
    expect(p.at(99)).toEqual(c[2]);
    expect(p.at(p.totalKm / 4)[0]).toBeCloseTo(77.6, 6);
    expect(p.at(p.totalKm * 0.75)[1]).toBeCloseTo(12.96, 6);
  });
  it('finds where a person is along the route, and how far off it', () => {
    const p = routePath([[77.6, 12.95], [77.6, 12.96], [77.61, 12.96]]);
    const on = p.nearest([77.6, 12.955]);
    expect(on.offKm).toBeCloseTo(0, 3);
    expect(on.km).toBeCloseTo(0.556, 1);
    expect(p.nearest([77.605, 12.97]).offKm).toBeCloseTo(1.106, 1);
    expect(p.nearest([77.7, 12.96]).km).toBeCloseTo(p.totalKm, 3);
  });
  it('repeated points do not break it', () => {
    const p = routePath([[77.6, 12.95], [77.6, 12.95], [77.61, 12.95]]);
    expect(p.at(0.0001).every(Number.isFinite)).toBe(true);
  });
});
