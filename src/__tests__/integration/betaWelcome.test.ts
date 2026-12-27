/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBetaWelcome } from '../../../supabase/functions/_shared/betaWelcome';

describe('Beta welcome mail', () => {
  test('iPhone without public link: explains TestFlight + "we unlock you", names their address', () => {
    const m = buildBetaWelcome({ firstName: 'Lena', email: 'lena@example.de', platform: 'ios' });
    assert.match(m.subject, /Du bist drin/);
    assert.match(m.text, /Hey Lena/);
    assert.match(m.text, /TestFlight/);
    assert.match(m.text, /lena@example\.de/);
    assert.match(m.text, /schalten dich in den nächsten Tagen frei/);
    assert.match(m.html, /apps\.apple\.com\/app\/testflight/);
  });
  test('iPhone with public TestFlight link: button to the link, no waiting text', () => {
    const m = buildBetaWelcome({ firstName: 'Lena', email: 'l@e.de', platform: 'ios', testflightUrl: 'https://testflight.apple.com/join/AbC123' });
    assert.match(m.html, /testflight\.apple\.com\/join\/AbC123/);
    assert.doesNotMatch(m.text, /nächsten Tagen/);
  });
  test('Android: waiting list text, no TestFlight steps', () => {
    const m = buildBetaWelcome({ firstName: 'Yahulan', email: 'y@e.de', platform: 'android' });
    assert.match(m.subject, /Liste/);
    assert.doesNotMatch(m.text, /TestFlight/);
  });
  test('names are HTML-escaped', () => {
    const m = buildBetaWelcome({ firstName: '<img src=x onerror=1>', email: 'a@b.de', platform: 'ios' });
    assert.doesNotMatch(m.html, /<img src=x/);
    assert.match(m.html, /&lt;img/);
  });
});
