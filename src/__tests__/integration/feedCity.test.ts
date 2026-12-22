/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cityOrFilter, onsiteTabLabel, userFeedCities } from '../../lib/feedCity';

describe('Feed "Meine Stadt"', () => {
  test('uses every city picked at sign-up, without "Andere" and duplicates', () => {
    assert.deepEqual(userFeedCities({ cities: ['Freiburg', 'Aalen', 'Düsseldorf', 'Andere', 'aalen'], city: 'Freiburg' }), ['Freiburg', 'Aalen', 'Düsseldorf']);
  });
  test('old profiles fall back to the single city', () => {
    assert.deepEqual(userFeedCities({ cities: [], city: 'Stuttgart' }), ['Stuttgart']);
    assert.deepEqual(userFeedCities({ cities: null, city: null }), []);
    assert.deepEqual(userFeedCities(null), []);
  });
  test('filter matches the cities exactly (no wildcards), quoted', () => {
    assert.equal(cityOrFilter(['Aalen', 'Düsseldorf']), 'city.ilike."Aalen",city.ilike."Düsseldorf"');
    assert.equal(cityOrFilter(['Bad "Cannstatt"%']), 'city.ilike."Bad Cannstatt"');
  });
});

describe('Feed "Vor Ort"', () => {
  test('tab shows the detected city', () => {
    assert.equal(onsiteTabLabel('Aalen'), 'Vor Ort · Aalen');
    assert.equal(onsiteTabLabel(null), 'Vor Ort');
  });
});
