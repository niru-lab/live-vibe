import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBusinessDashboardCsv,
  buildFunnel,
  changePercent,
  displayAggregateCount,
  funnelConversion,
  isDashboardRangeAllowed,
  type BusinessDashboardData,
} from '../../lib/businessDashboard';

const metrics = { views: 100, interest: 50, going: 25, guests: 10, redeemed: 5, reviews: 5 };
const fixture: BusinessDashboardData = {
  plan: 'pro', range: '7d', from: '2026-12-08', to: '2026-12-15', generated_at: '2026-12-15',
  current: metrics, previous: metrics, timeline: [], heatmap: [], deals: [], redemption_hours: [],
  reviews: { available: true, count: 5, overall: 4.5, music: 4, service: 5, drinks: 4, wait: 3, trend: [] },
  events: [], returning: { available: false, total: null, returning: null, percent: null },
  ads: { tracking_available: false, items: [] },
};

describe('business dashboard rules', () => {
  it('does not display exact positive counts below ten', () => {
    assert.equal(displayAggregateCount(1), '<10');
    assert.equal(displayAggregateCount(9), '<10');
    assert.equal(displayAggregateCount(10), '10');
    assert.equal(displayAggregateCount(0), '0');
  });
  it('allows 90 days from Prime and 12 months only with Pro', () => {
    assert.equal(isDashboardRangeAllowed('7d', 'free'), true);
    assert.equal(isDashboardRangeAllowed('90d', 'free'), false);
    assert.equal(isDashboardRangeAllowed('90d', 'prime'), true);
    assert.equal(isDashboardRangeAllowed('12m', 'prime'), false);
    assert.equal(isDashboardRangeAllowed('12m', 'pro'), true);
  });

  it('calculates change against the previous period without inventing a zero baseline', () => {
    assert.equal(changePercent(150, 100), 50);
    assert.equal(changePercent(50, 100), -50);
    assert.equal(changePercent(10, 0), null);
  });

  it('calculates each funnel conversion from its neighbouring stage', () => {
    assert.equal(funnelConversion(100, 25), 25);
    assert.equal(funnelConversion(0, 25), null);
    assert.deepEqual(buildFunnel(metrics).map((step) => step.conversion), [null, 50, 50, 40, 50, 100]);
  });

  it('keeps CSV export Pro-only and escapes spreadsheet formulas', () => {
    assert.throws(() => buildBusinessDashboardCsv({ ...fixture, plan: 'free' }, undefined, 'Test'), /Pro/);
    const csv = buildBusinessDashboardCsv(fixture, undefined, '=Feyrn Test');
    assert.match(csv, /'=Feyrn Test/);
    assert.doesNotMatch(csv, /business-test@feyrn\.de/);
  });
});
