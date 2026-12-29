/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUSINESS_PLANS, adReachErrorMessage, canUseAdReach } from '../../lib/businessPlans';

describe('Ad reach by plan (mirrors migration 0043)', () => {
  test('city for every plan', () => {
    for (const p of ['free', 'prime', 'pro'] as const) assert.equal(canUseAdReach(p, 'city'), true);
  });
  test('selected cities only with Pro', () => {
    assert.equal(canUseAdReach('free', 'cities'), false);
    assert.equal(canUseAdReach('prime', 'cities'), false);
    assert.equal(canUseAdReach('pro', 'cities'), true);
  });
  test('Germany locked for every plan (boost follows)', () => {
    for (const p of ['free', 'prime', 'pro'] as const) assert.equal(canUseAdReach(p, 'germany'), false);
  });
  test('legacy region ads keep working', () => assert.equal(canUseAdReach('prime', 'region'), true));
  test('plan cards name the difference', () => {
    assert.ok(BUSINESS_PLANS.prime.features.includes('Reichweite: Deine Stadt'));
    assert.ok(BUSINESS_PLANS.pro.features.includes('Reichweite: Bis zu 10 Städte'));
  });
  test('server errors become readable toasts', () => {
    assert.match(adReachErrorMessage({ message: 'AD_REACH_REQUIRES_PRO' })!, /ab Pro/);
    assert.match(adReachErrorMessage(new Error('AD_REACH_LOCKED'))!, /Deutschland-Boost/);
    assert.equal(adReachErrorMessage({ message: 'other' }), null);
  });
});
