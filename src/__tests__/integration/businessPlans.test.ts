/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUSINESS_PLANS, canActivateAd, planChangeKind, planFromSubscription } from '../../lib/businessPlans';

const now = new Date('2026-12-15T12:00:00Z');
const future = '2027-01-15T12:00:00Z';
const past = '2026-12-01T12:00:00Z';

describe('Feyrn for Business: plans', () => {
  test('Prime costs 99 and Pro 159 per month, Kostenlos is free', () => {
    assert.equal(BUSINESS_PLANS.free.priceEur, 0);
    assert.equal(BUSINESS_PLANS.prime.priceEur, 99);
    assert.equal(BUSINESS_PLANS.pro.priceEur, 159);
  });

  test('0 / 3 / 10 ads may run at the same time', () => {
    assert.equal(canActivateAd('free', 0), false);
    assert.equal(canActivateAd('prime', 2), true);
    assert.equal(canActivateAd('prime', 3), false);
    assert.equal(canActivateAd('pro', 9), true);
    assert.equal(canActivateAd('pro', 10), false);
  });

  test('a paid plan is unlocked only while the subscription is running', () => {
    assert.equal(planFromSubscription(null, now), 'free');
    assert.equal(planFromSubscription({ price_id: 'business_prime_monthly', status: 'active', current_period_end: future }, now), 'prime');
    assert.equal(planFromSubscription({ price_id: 'business_pro_monthly', status: 'canceled', current_period_end: future }, now), 'pro');
    assert.equal(planFromSubscription({ price_id: 'business_pro_monthly', status: 'canceled', current_period_end: past }, now), 'free');
    assert.equal(planFromSubscription({ price_id: 'business_pro_monthly', status: 'incomplete', current_period_end: future }, now), 'free');
  });

  test('Prime to Pro is an immediate upgrade, Pro to Prime is a renewal downgrade', () => {
    assert.equal(planChangeKind('prime', 'pro'), 'upgrade');
    assert.equal(planChangeKind('pro', 'prime'), 'downgrade');
    assert.equal(planChangeKind('prime', 'prime'), 'same');
  });

  test('an expired paid plan falls back to the zero-ad limit', () => {
    const expired = { price_id: 'business_pro_monthly', status: 'canceled', current_period_end: past };
    assert.equal(planFromSubscription(expired, now), 'free');
    assert.equal(canActivateAd(planFromSubscription(expired, now), 0), false);
  });
});
