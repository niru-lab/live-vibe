import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AD_AGE_GROUPS, AD_FEED_INTERVAL, AD_REACH_OPTIONS, adAgeGroup, adAudienceSummary, interleaveAds, promotesAlcohol, type FeedAd } from '@/lib/feedAds';

const ad = (id: string): FeedAd => ({ ad_id: id, title: id, body: null, venue_id: `v-${id}`, venue_name: id, venue_logo: null, venue_city: null, event_id: null });
const posts = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const kinds = (items: ReturnType<typeof interleaveAds<string>>) => items.map((i) => (i.kind === 'ad' ? `AD:${i.ad.ad_id}` : i.post));

describe('ads in the guest feed', () => {
  it('shows the first ad only after five regular posts', () => {
    assert.equal(AD_FEED_INTERVAL, 5);
    assert.deepEqual(kinds(interleaveAds(posts(4), [ad('a')])), ['p1', 'p2', 'p3', 'p4']);
    assert.deepEqual(kinds(interleaveAds(posts(6), [ad('a')])), ['p1', 'p2', 'p3', 'p4', 'p5', 'AD:a', 'p6']);
  });

  it('keeps five posts between ads and never repeats an ad', () => {
    assert.deepEqual(kinds(interleaveAds(posts(16), [ad('a'), ad('b')])), [
      'p1', 'p2', 'p3', 'p4', 'p5', 'AD:a', 'p6', 'p7', 'p8', 'p9', 'p10', 'AD:b',
      'p11', 'p12', 'p13', 'p14', 'p15', 'p16',
    ]);
  });

  it('treats every drink except the alcohol-free ones as alcohol advertising', () => {
    assert.equal(promotesAlcohol(['Alkoholfrei', 'Mate']), false);
    assert.equal(promotesAlcohol(['Mate', 'Gin Tonic']), true);
    assert.equal(promotesAlcohol([]), false);
  });

  it('offers the age groups 18–21, 22–26, 27–30, 31–35, 36–45 and 46+ and sorts every adult into exactly one', () => {
    assert.deepEqual(AD_AGE_GROUPS.map((g) => g.label), ['18–21', '22–26', '27–30', '31–35', '36–45', '46+']);
    const expected: [number, string | null][] = [
      [17, null], [18, '18-21'], [21, '18-21'], [22, '22-26'], [26, '22-26'], [27, '27-30'], [30, '27-30'],
      [31, '31-35'], [35, '31-35'], [36, '36-45'], [45, '36-45'], [46, '46+'], [80, '46+'],
    ];
    for (const [age, group] of expected) assert.equal(adAgeGroup(age), group, `age ${age}`);
    assert.equal(adAgeGroup(null), null);
  });

  it('lets a venue pick its own city, chosen cities or all of Germany as the place', () => {
    assert.deepEqual(AD_REACH_OPTIONS.map((o) => o.id), ['city', 'cities', 'germany']);
    assert.equal(
      adAudienceSummary({ reach: 'cities', target_cities: ['Berlin', 'Hamburg'], age_groups: ['22-26', '18-21'], genres: ['Techno'], drinks: [], venue_types: ['Club'] }),
      'Berlin, Hamburg · 18–21, 22–26 Jahre · Techno · Club',
    );
    assert.equal(adAudienceSummary({ reach: 'germany', target_cities: [], age_groups: [], genres: [], drinks: [], venue_types: [] }), 'Deutschlandweit');
  });
});
