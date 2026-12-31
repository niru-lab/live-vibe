/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { filterVenues, hasContentFilters, matchesEventFilters, venueCategoriesOf } from '../../lib/discoverFilters';
import { priceTierSign } from '../../lib/priceTier';
import type { FilterState } from '../../components/discover/DiscoverFilters';

const base: FilterState = { city: null, category: [], music: [], vibes: [], time: null, price: null, radius: null, socialCloud: null };
const ev = (o: Partial<Parameters<typeof matchesEventFilters>[0]>) => ({
  id: 'e', name: 'Party', category: 'club', starts_at: new Date().toISOString(), music_genres: ['Techno'], ...o,
});

describe('Discover filter: multi-select', () => {
  test('no selection = everything', () => {
    assert.equal(hasContentFilters(base), false);
    assert.equal(matchesEventFilters(ev({}), base), true);
  });
  test('categories are OR within the group', () => {
    const f = { ...base, category: ['Bar', 'Club'] };
    assert.equal(matchesEventFilters(ev({ category: 'club' }), f), true);
    assert.equal(matchesEventFilters(ev({ category: 'bar' }), f), true);
    assert.equal(matchesEventFilters(ev({ category: 'festival' }), f), false);
    assert.equal(matchesEventFilters(ev({ category: 'festival' }), { ...base, category: ['Bar', 'Events'] }), true);
  });
  test('music is OR, groups are AND', () => {
    const f = { ...base, category: ['Club'], music: ['House', 'Hip-Hop'] };
    assert.equal(matchesEventFilters(ev({ music_genres: ['Hip-Hop'] }), f), true);
    assert.equal(matchesEventFilters(ev({ music_genres: ['Techno'] }), f), false);
    assert.equal(matchesEventFilters(ev({ category: 'bar', music_genres: ['House'] }), f), false);
  });
  test('venues: several venue categories at once', () => {
    const venues = [{ id: '1', name: 'A', category: 'bar' }, { id: '2', name: 'B', category: 'club' }, { id: '3', name: 'C', category: 'cafe' }];
    const kept = filterVenues(venues, [], { ...base, category: ['Bar', 'Café'] }).map((v) => v.id);
    assert.deepEqual(kept, ['1', '3']);
    assert.deepEqual(venueCategoriesOf({ ...base, category: ['Club', 'Events'] }), ['club']);
  });
});

describe('Price tier sign', () => {
  test('€ / €€ / €€€ / Gratis', () => {
    assert.equal(priceTierSign('student'), '€');
    assert.equal(priceTierSign('mid'), '€€');
    assert.equal(priceTierSign('premium'), '€€€');
    assert.equal(priceTierSign('free'), 'Gratis');
    assert.equal(priceTierSign(null), null);
  });
});
