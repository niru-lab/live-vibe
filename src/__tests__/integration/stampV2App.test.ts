/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { counterAppLink, counterTokenFromUrl, guestStampMessage, stampCardHint, stampCardValidity } from '../../lib/stampCards';
import { dealHoldMessage } from '../../lib/offers';
import { buildRegions, MAX_REGIONS, type GeofenceCandidate } from '../../lib/geofence';
import { isAlwaysOpenPath } from '../../lib/businessLaunch';

const tok = 't' + 'b2'.repeat(16);

describe('Counter QR deep links', () => {
  test('website, www and app scheme open the stamp page', () => {
    assert.equal(counterTokenFromUrl(`https://www.feyrn.de/s/${tok}`), tok);
    assert.equal(counterTokenFromUrl(`https://feyrn.de/s/${tok}?x=1`), tok);
    assert.equal(counterTokenFromUrl(`de.feyrn.app://s/${tok}`), tok);
    assert.equal(counterTokenFromUrl(counterAppLink(tok)), tok);
  });
  test('other links and the login callback are ignored', () => {
    assert.equal(counterTokenFromUrl('de.feyrn.app://login-callback'), null);
    assert.equal(counterTokenFromUrl(`https://evil.example/s/${tok}`), null);
    assert.equal(counterTokenFromUrl(`https://www.feyrn.de/s/t123`), null);
    assert.equal(counterTokenFromUrl(undefined), null);
  });
  test('/s/ stays reachable on the published site, /search does not', () => {
    assert.equal(isAlwaysOpenPath(`/s/${tok}`), true);
    assert.equal(isAlwaysOpenPath('/search'), false);
  });
});

describe('Guest copy', () => {
  test('stamp results speak to the guest', () => {
    assert.match(guestStampMessage('no_card').hint, /Profil der Location/);
    assert.equal(guestStampMessage('stamped').ok, true);
    assert.equal(guestStampMessage('weird').title, 'QR-Code unbekannt');
  });
  test('deal hold results', () => {
    assert.equal(dealHoldMessage('ok').ok, true);
    assert.equal(dealHoldMessage('too_far').ok, false);
    assert.equal(dealHoldMessage('nonsense').title, 'Deal abgelaufen');
  });
  test('reward hint points to press-and-hold', () => {
    assert.match(stampCardHint({ stamps: 8, stamps_required: 8, reward: 'x', reward_id: 'r', stamped_tonight: false, card_status: 'active' }), /Gedrückt halten/);
  });
  test('validity line', () => {
    assert.equal(stampCardValidity({ ends_at: null, card_ended: false, reward_id: null, reward_valid_until: null }), '');
    assert.match(stampCardValidity({ ends_at: '2027-03-31T21:59:00Z', card_ended: false, reward_id: null, reward_valid_until: null }), /Gültig bis 31\.03\.2027/);
    assert.match(stampCardValidity({ ends_at: '2027-03-31T21:59:00Z', card_ended: true, reward_id: 'r', reward_valid_until: '2027-04-14T21:59:00Z' }), /noch bis 14\.04\.2027/);
    assert.equal(stampCardValidity({ ends_at: '2027-03-31T21:59:00Z', card_ended: true, reward_id: null, reward_valid_until: null }), 'Karte beendet');
  });
});

describe('Geofence regions', () => {
  const now = new Date('2026-12-30T20:00:00Z');
  const c = (o: Partial<GeofenceCandidate>): GeofenceCandidate => ({
    kind: 'new', offerId: 'o', venueId: 'v', venueName: 'Bar', lat: 48.8, lng: 10.1, title: 'Shot', displayText: '2für1',
    startsAt: '2026-12-30T18:00:00Z', endsAt: '2026-12-30T23:00:00Z', ...o,
  });

  test('claimed deal wins per venue and gets the "hier einlösbar" text', () => {
    const r = buildRegions([c({ offerId: 'a' }), c({ offerId: 'b', kind: 'claimed' })], now);
    assert.equal(r.length, 1);
    assert.equal(r[0].title, '📍 Dein Deal ist hier einlösbar');
    assert.equal(r[0].url, '/deals');
    assert.equal(r[0].id, 'feyrn-v');
    assert.equal(r[0].body, 'Bar: 2für1 · Shot');
  });
  test('ended, far-future and coordinate-less deals are dropped', () => {
    const r = buildRegions([
      c({ venueId: 'ended', endsAt: '2026-12-30T19:00:00Z' }),
      c({ venueId: 'later', startsAt: '2027-01-05T18:00:00Z', endsAt: '2027-01-05T23:00:00Z' }),
      c({ venueId: 'nocoords', lat: null }),
      c({ venueId: 'ok' }),
    ], now);
    assert.deepEqual(r.map((x) => x.venueId), ['ok']);
    assert.equal(r[0].url, '/venues/ok');
  });
  test('max 20, claimed first, then nearest', () => {
    const many = Array.from({ length: 30 }, (_, i) => c({ venueId: `v${i}`, lat: 48 + i * 0.01 }));
    many.push(c({ venueId: 'mine', kind: 'claimed', lat: 49.5 }));
    const r = buildRegions(many, now, { lat: 48, lng: 10.1 });
    assert.equal(r.length, MAX_REGIONS);
    assert.equal(r[0].venueId, 'mine');
    assert.equal(r[1].venueId, 'v0');
  });
});
