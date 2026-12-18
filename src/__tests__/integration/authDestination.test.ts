/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { authReturnDestination, profileAuthDestination } from '../../lib/authDestination';

describe('Anmeldung: App und Business bleiben getrennt', () => {
  test('Gäste landen trotz Business-Rücksprung im Feed', () => {
    for (const path of ['/business', '/business/plans', '/business/dashboard?bereich=publikum']) {
      assert.equal(authReturnDestination('/feed', path), '/feed');
    }
  });
  test('Venue-Konten behalten den ausdrücklich gewählten Business-Rücksprung', () => {
    assert.equal(authReturnDestination('/events', '/business/plans'), '/business/plans');
  });
  test('Normale Anmeldung führt Gäste in den Feed und Venues zu Events', () => {
    assert.equal(authReturnDestination('/feed', null), '/feed');
    assert.equal(authReturnDestination('/events', null), '/events');
  });
  test('Event- und Deal-Rücksprünge bleiben erhalten', () => {
    for (const path of ['/events/123', '/deals']) assert.equal(authReturnDestination('/feed', path), path);
  });
  test('Rolle und Einrichtung haben Vorrang vor jedem Rücksprung', () => {
    for (const home of ['/role', '/onboarding', '/onboarding-venue']) {
      assert.equal(authReturnDestination(home, '/business/plans'), home);
    }
    assert.equal(profileAuthDestination({ role: null, onboarding_complete: true }), '/role');
    assert.equal(profileAuthDestination(null), '/role');
    assert.equal(profileAuthDestination({ role: 'guest', onboarding_complete: false }), '/onboarding');
    assert.equal(profileAuthDestination({ role: 'venue_owner', onboarding_complete: false }), '/onboarding-venue');
    assert.equal(profileAuthDestination({ role: 'guest', onboarding_complete: true }), '/feed');
    assert.equal(profileAuthDestination({ role: 'venue_owner', onboarding_complete: true }), '/events');
  });
  test('Externe Rücksprünge werden nicht übernommen', () => {
    for (const path of ['https://example.org', '//example.org', '/\\example.org']) {
      assert.equal(authReturnDestination('/feed', path), '/feed');
    }
  });
});