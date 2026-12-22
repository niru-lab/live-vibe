/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { placeFromEvent, placeFromVenue, mediaSizeError } from '../../lib/postTag';

const base = { id: 'e1', venue_id: 'v1', latitude: 48.77, longitude: 9.18, category: 'club', visibility: 'public', venue: null };

describe('Post tag → venue + coordinates', () => {
  test('venue tag: links venue and gives coords', () => {
    assert.deepEqual(placeFromVenue({ id: 'v1', latitude: 48.7, longitude: 9.1 }), { tagId: 'v1', venueId: 'v1', coords: { lat: 48.7, lng: 9.1 } });
  });
  test('event tag links the event venue', () => assert.equal(placeFromEvent(base).venueId, 'v1'));
  test('public event uses its coords, falls back to venue coords', () => {
    assert.deepEqual(placeFromEvent(base).coords, { lat: 48.77, lng: 9.18 });
    assert.deepEqual(placeFromEvent({ ...base, latitude: null, longitude: null, venue: { latitude: 1, longitude: 2 } }).coords, { lat: 1, lng: 2 });
  });
  test('house party / private event never hands out coords', () => {
    assert.equal(placeFromEvent({ ...base, category: 'house_party' }).coords, null);
    assert.equal(placeFromEvent({ ...base, visibility: 'private' }).coords, null);
  });
  test('missing coords → null (Moment X then needs a picked location)', () => {
    assert.equal(placeFromVenue({ id: 'v', latitude: null, longitude: null }).coords, null);
  });
});

describe('Upload size limits', () => {
  test('image ≤ 15 MB ok, bigger rejected', () => {
    assert.equal(mediaSizeError({ size: 15 * 1024 * 1024, type: 'image/jpeg' }), null);
    assert.match(mediaSizeError({ size: 16 * 1024 * 1024, type: 'image/jpeg' }) ?? '', /Bild zu groß/);
  });
  test('video ≤ 50 MB ok, bigger rejected', () => {
    assert.equal(mediaSizeError({ size: 40 * 1024 * 1024, type: 'video/mp4' }), null);
    assert.match(mediaSizeError({ size: 60 * 1024 * 1024, type: 'video/quicktime' }) ?? '', /Video zu groß/);
  });
});
