/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePostScore, engagementFactor } from '@/hooks/useFeedAlgorithm';
import type { PostWithAuthor } from '@/hooks/usePosts';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const post = (id: string, h: number, likes: number, comments: number) =>
  ({ id, created_at: hoursAgo(h), likes_count: likes, comments_count: comments, author: null, is_moment_x: false, music_url: null, location_name: null, city: null, event: null } as unknown as PostWithAuthor);
const score = (p: PostWithAuthor) => calculatePostScore(p, [], new Map());

// Decision 01.01.2027: likes/comments count fully on fresh posts and fade with the post's age.
describe('Feed: likes and comments age with the post', () => {
  test('factor: 100 % under 24 h, 50 % under 48 h, then 0', () => {
    assert.equal(engagementFactor(0), 1);
    assert.equal(engagementFactor(23.9), 1);
    assert.equal(engagementFactor(24), 0.5);
    assert.equal(engagementFactor(47.9), 0.5);
    assert.equal(engagementFactor(48), 0);
    assert.equal(engagementFactor(72), 0);
  });

  test('a 3-day-old hit (20 likes, 5 comments) no longer beats tonight’s new post', () => {
    assert.ok(score(post('new', 0, 0, 0)) > score(post('old', 72, 20, 5)));
  });

  test('likes on current posts still count fully', () => {
    const fresh = score(post('a', 2, 10, 2));
    const freshNoLikes = score(post('b', 2, 0, 0));
    assert.ok(Math.abs(fresh - freshNoLikes - (10 * 2 + 2 * 3)) < 0.01);
  });

  test('yesterday’s post keeps half of its likes points', () => {
    const d = score(post('c', 30, 10, 0)) - score(post('d', 30, 0, 0));
    assert.ok(Math.abs(d - 10) < 0.01);
  });
});
