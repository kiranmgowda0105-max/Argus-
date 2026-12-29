import { describe, it, expect } from 'vitest';
import { buildIndex, fold, searchPlaces, similar, words } from '../src/lib/placeSearch.js';

const kinds = ['area', 'school', 'hospital', 'station', 'park', 'place_of_worship'];
const places = [
  ['Basaveshwaranagar', 1298700, 7753800, 0],
  ['Koramangala', 1293500, 7762400, 0],
  ['Koramangala 5th Block', 1293400, 7761700, 0],
  ['Carmel High School', 1298900, 7754000, 1],
  ['VLS International', 1298500, 7753500, 1],
  ['Bethany High School', 1293600, 7762300, 1],
  ['National Public School', 1298000, 7755400, 1],
  ['Apollo Hospital', 1289600, 7759900, 2],
  ['Lalbagh', 1294600, 7758000, 3],
  ['Lalbagh Botanical Garden', 1295000, 7758500, 4],
  ['R. V. College of Engineering', 1292300, 7749900, 1],
  ['Kormangala Methodist Church', 1293300, 7762500, 5],
];
const index = buildIndex({ kinds, places });
const names = (q, o) => searchPlaces(index, q, o).results.map((r) => r.name);

describe('spelling', () => {
  it('accepts common variants but keeps different words and numbers apart', () => {
    expect(fold('basaveshwaranagara')).toBe(fold('basaveswaranagar'));
    expect(similar('basveshwanagar', 'basaveshwaranagar')).toBeGreaterThan(0.75);
    expect(similar('cristh', 'christ')).toBeGreaterThan(0.75);
    expect(similar('1st', '2nd')).toBe(0);
    expect(similar('apollo', 'carmel')).toBe(0);
  });
  it('joins initials written apart', () => expect(words('R. V. College of Engineering')).toEqual(['rv', 'college', 'engineering']));
});

describe('searchPlaces', () => {
  it('finds a misspelt area as one clear answer', () => {
    expect(names('Basveshwanagar')).toEqual(['Basaveshwaranagar']);
    expect(searchPlaces(index, 'Kormangala')).toMatchObject({ unsure: false, results: [{ name: 'Koramangala', area: true }] });
    expect(names('koramangala 5th block')).toEqual(['Koramangala 5th Block']);
  });
  it('offers only the schools near the area for "school <area>"', () => {
    const r = searchPlaces(index, 'school Basveshwanagar');
    expect(r.unsure).toBe(true);
    expect(r.results.map((p) => p.name)).toEqual(expect.arrayContaining(['Carmel High School', 'VLS International']));
    expect(r.results.map((p) => p.name)).not.toContain('Bethany High School');
  });
  it('goes straight to a named school, also by initials', () => {
    expect(names('carmel school basaveshwaranagar')).toEqual(['Carmel High School']);
    expect(names('NPS')).toEqual(['National Public School']);
    expect(names('RVCE')).toEqual(['R. V. College of Engineering']);
  });
  it('shows both the garden and its metro stop', () => expect(names('lalbagh').sort()).toEqual(['Lalbagh', 'Lalbagh Botanical Garden']));
  it('returns nothing for nonsense', () => {
    expect(names('zzqqxx nowhere')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });
});
