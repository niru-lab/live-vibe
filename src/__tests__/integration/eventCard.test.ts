/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, eventDistanceLabel, eventTimeLabel, formatDistance, isEventLive, socialLine } from '../../lib/eventCard';

const now = new Date(2026, 10, 27, 23, 10); // Fr., 27.11.2026 23:10 local

describe('Event card: time label', () => {
  test('today', () => assert.equal(eventTimeLabel(new Date(2026, 10, 27, 23, 0).toISOString(), now), 'Heute, 23:00'));
  test('tomorrow', () => assert.equal(eventTimeLabel(new Date(2026, 10, 28, 22, 0).toISOString(), now), 'Morgen, 22:00'));
  test('later', () => assert.match(eventTimeLabel(new Date(2026, 10, 30, 21, 30).toISOString(), now), /^Mo\.?, 30\.11\. · 21:30$/));
});

describe('Event card: live', () => {
  test('started, no end → live for 6 h', () => {
    assert.equal(isEventLive({ starts_at: new Date(2026, 10, 27, 22, 0).toISOString() }, now), true);
    assert.equal(isEventLive({ starts_at: new Date(2026, 10, 27, 16, 0).toISOString() }, now), false);
  });
  test('not started yet → not live', () => assert.equal(isEventLive({ starts_at: new Date(2026, 10, 27, 23, 30).toISOString() }, now), false));
});

describe('Event card: distance', () => {
  const me = { lat: 48.8378, lng: 10.0933 }; // Aalen
  test('formats like the design', () => {
    assert.equal(formatDistance(1.234), '1,2 km');
    assert.equal(formatDistance(0.34), '350 m');
    assert.equal(formatDistance(0.01), '50 m');
  });
  test('roughly correct', () => {
    const d = distanceKm(me, { lat: 48.8378 + 0.009, lng: 10.0933 }); // ~1 km north
    assert.ok(d > 0.95 && d < 1.05, String(d));
  });
  test('only for public events with a known position', () => {
    const ev = { latitude: 48.84, longitude: 10.1, visibility: 'public' };
    assert.ok(eventDistanceLabel(ev, me));
    assert.equal(eventDistanceLabel({ ...ev, visibility: 'private' }, me), null);
    assert.equal(eventDistanceLabel(ev, null), null);
    assert.equal(eventDistanceLabel({ ...ev, latitude: null }, me), null);
  });
});

describe('Event card: social line', () => {
  test('live shows who is there', () => assert.equal(socialLine({ going: 248, interested: 400 }, true), '248 sind dabei'));
  test('upcoming shows the bigger number', () => {
    assert.equal(socialLine({ going: 10, interested: 124 }, false), '124 interessiert');
    assert.equal(socialLine({ going: 30, interested: 5 }, false), '30 sind dabei');
  });
  test('singular and empty', () => {
    assert.equal(socialLine({ going: 1, interested: 0 }, true), '1 ist dabei');
    assert.equal(socialLine({ going: 0, interested: 0 }, false), null);
  });
});

describe('Events over midnight (20:00–03:00)', async () => {
  const { isEventOnDay, notEndedFilter, eventEnd } = await import('../../lib/eventCard');
  const { getEventStatus } = await import('../../lib/utils');
  const party = { starts_at: new Date(2026, 11, 22, 20, 0).toISOString(), ends_at: new Date(2026, 11, 23, 3, 0).toISOString() };
  const at = (h: number, m = 0, d = 22) => new Date(2026, 11, d, h, m);

  test('still live at 20:01 and 01:00, ended at 03:01', () => {
    assert.equal(isEventLive(party, at(20, 1)), true);
    assert.equal(isEventLive(party, at(1, 0, 23)), true);
    assert.equal(isEventLive(party, at(3, 1, 23)), false);
  });
  test('"Heute" chip at 01:00 still shows the party that started yesterday 20:00', () => {
    assert.equal(isEventOnDay(party, at(0, 0, 23), at(1, 0, 23)), true);
    assert.equal(isEventOnDay(party, at(0, 0, 22), at(21, 0)), true);
    // "Morgen" chip on the 22nd does not list tonight's party
    assert.equal(isEventOnDay(party, at(0, 0, 23), at(21, 0)), false);
  });
  test('no end time → running 6 h, not "Done" at midnight', () => {
    const noEnd = { starts_at: party.starts_at, ends_at: null };
    assert.equal(eventEnd(noEnd).getTime(), at(2, 0, 23).getTime());
    // getEventStatus uses Date.now(); check the rule via an event that started 30 min ago
    const started = new Date(Date.now() - 30 * 60_000).toISOString();
    assert.equal(getEventStatus(started, null).label, 'Aktiv');
    const old = new Date(Date.now() - 7 * 3600_000).toISOString();
    assert.equal(getEventStatus(old, null).label, 'Done');
  });
  test('query filter: not ended yet (end ≥ now, or no end and started < 6 h ago)', () => {
    const f = notEndedFilter(new Date('2026-12-22T20:01:00.000Z'));
    assert.equal(f, 'ends_at.gte."2026-12-22T20:01:00.000Z",and(ends_at.is.null,starts_at.gte."2026-12-22T14:01:00.000Z")');
  });
});
