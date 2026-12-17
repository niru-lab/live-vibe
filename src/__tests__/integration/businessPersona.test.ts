import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  freshnessLabel,
  isPersonaAllowed,
  normalizePersonaAges,
  personaAgeLabel,
  personaPercentLabel,
} from '../../lib/businessDashboard';

describe('party persona rules', () => {
  it('is available for Pro only', () => {
    assert.equal(isPersonaAllowed('free'), false);
    assert.equal(isPersonaAllowed('prime'), false);
    assert.equal(isPersonaAllowed('pro'), true);
  });
  it('never selects ages below 18', () => {
    assert.deepEqual(normalizePersonaAges('16', '17'), { min: 18, max: 18 });
    assert.deepEqual(normalizePersonaAges(19, 19), { min: 19, max: 19 });
    assert.deepEqual(normalizePersonaAges('30', '21'), { min: 21, max: 30 });
    assert.deepEqual(normalizePersonaAges(null, null), { min: 18, max: 21 });
  });
  it('labels a single age, a span and an open end', () => {
    assert.equal(personaAgeLabel({ min: 19, max: 19 }), '19 Jahre');
    assert.equal(personaAgeLabel({ min: 18, max: 21 }), '18–21 Jahre');
    assert.equal(personaAgeLabel({ min: 30, max: 99 }), 'ab 30 Jahren');
  });
  it('shows shares only as rough values', () => {
    assert.equal(personaPercentLabel(45), 'ca. 45 %');
    assert.equal(personaPercentLabel(0), 'unter 5 %');
  });
});

describe('live dashboard freshness', () => {
  it('tells how old the numbers are', () => {
    assert.equal(freshnessLabel(1_000_000, 1_004_000), 'Stand: gerade eben');
    assert.equal(freshnessLabel(1_000_000, 1_040_000), 'Stand: vor 40 Sekunden');
    assert.equal(freshnessLabel(1_000_000, 1_060_000), 'Stand: vor 1 Minute');
    assert.equal(freshnessLabel(1_000_000, 1_185_000), 'Stand: vor 3 Minuten');
  });
});
