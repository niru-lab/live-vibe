/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { notificationHref, notificationText } from '@/lib/notificationHelpers';

// Bug 01.01.2027: tapping a like/comment notification "jumped back" to the feed.
// The link was '/', which redirects logged-in users to /feed and drops the ?post / ?venue parameter.
describe('Notification and in-app links keep their target', () => {
  const actor = { username: 'max' };
  test('like / comment / mention on a post open that post', () => {
    for (const type of ['like', 'comment', 'mention']) {
      assert.equal(notificationHref({ type, ref_type: 'post', ref_id: 'p1', actor }), '/feed?post=p1');
    }
  });
  test('other notifications keep their targets', () => {
    assert.equal(notificationHref({ type: 'follow', ref_type: 'profile', ref_id: 'x', actor }), '/profile/max');
    assert.equal(notificationHref({ type: 'like', ref_type: 'event', ref_id: 'e1', actor }), '/events/e1');
    assert.equal(notificationHref({ type: 'message_request', ref_type: 'dm', ref_id: null, actor }), '/messages');
    assert.equal(notificationHref({ type: 'x', ref_type: null, ref_id: null, actor: null }), '/feed');
  });
  test('like/comment texts name post or event correctly (was always "Event")', () => {
    assert.equal(notificationText('like', 'Max', 'post'), 'Max mag deinen Post ❤️');
    assert.equal(notificationText('like', 'Max', 'event'), 'Max mag dein Event ❤️');
    assert.equal(notificationText('comment', 'Max', 'post'), 'Max hat deinen Post kommentiert 💬');
    assert.equal(notificationText('comment', 'Max', 'event'), 'Max hat dein Event kommentiert 💬');
  });
  test("no in-app link points to '/?…' (the query would be lost)", () => {
    const hits = execSync("grep -rnE \"navigate\\(\\s*[\\`'\\\"]/\\?|to=[\\\"'{\\`]+/\\?\" src --include=*.tsx --include=*.ts || true").toString()
      .split('\n').filter((l) => l && !l.includes('__tests__'));
    assert.deepEqual(hits, []);
  });
  test('after posting the app goes straight to the feed (no welcome-screen flash)', () => {
    assert.ok(!readFileSync('src/pages/CreatePost.tsx', 'utf8').includes("navigate('/');"));
    assert.ok(!readFileSync('src/pages/CreateCarousel.tsx', 'utf8').includes("navigate('/');"));
  });
});
