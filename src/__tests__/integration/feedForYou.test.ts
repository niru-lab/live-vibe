/// <reference types="node" />
import { describe, test as it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMPTY_FOR_YOU, FEED_TAB_LABELS, isMissingFeedFunction } from '@/lib/feedForYou';

// Beta bug 01.01.2027: a stranger's brand-new post landed on top of every "Alle" feed,
// because that tab loaded the newest posts of everyone. "Für dich" now asks the server for connected posts only.
describe('Feed "Für dich"', () => {
  const hook = readFileSync('src/hooks/usePosts.ts', 'utf8');
  const sql = readFileSync('drizzle/migrations/0045_feed_for_you.sql', 'utf8');

  it('the default tab is "Für dich" and it loads feed_for_you instead of all posts', () => {
    assert.equal(FEED_TAB_LABELS.all, 'Für dich');
    assert.ok(hook.includes("opts.mode === 'all'"));
    assert.ok(hook.includes("rpc('feed_for_you'"));
    // the rpc must stay bound to the client, otherwise every call fails before it reaches the server
    assert.ok(hook.includes('supabase.rpc.bind(supabase)'));
  });

  it('only shows connected posts: own, following, followers, followed venues, matching music', () => {
    assert.ok(sql.includes('po.author_id = me.id'));
    assert.ok(sql.includes('po.author_id IN (SELECT pid FROM circle)'));
    assert.ok(sql.includes('v.owner_profile_id IN (SELECT pid FROM following)'));
    assert.ok(sql.includes('ANY (me.genres)'));
    assert.ok(sql.includes('SECURITY INVOKER')); // blocks and visibility rules still apply
  });

  it('falls back to the old list only when the server function is missing', () => {
    assert.equal(isMissingFeedFunction({ code: 'PGRST202', message: 'Could not find the function public.feed_for_you' }), true);
    assert.equal(isMissingFeedFunction({ code: '42883', message: 'function feed_for_you does not exist' }), true);
    assert.equal(isMissingFeedFunction({ code: '42501', message: 'permission denied' }), false);
    assert.equal(isMissingFeedFunction(null), false);
  });

  it('an empty "Für dich" points to "Meine Stadt"', () => {
    assert.equal(EMPTY_FOR_YOU.action, 'Meine Stadt ansehen');
  });
});
