import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AD_FEED_INTERVAL, interleaveAds, promotesAlcohol, type FeedAd } from '@/lib/feedAds';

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
});
