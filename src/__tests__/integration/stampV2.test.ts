/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { counterUrl, messageSettingsError, parseCounterToken, parseScanCode, toggleDay, stampScanMessage } from '../../lib/stampCards';

const tok = 't' + 'a1'.repeat(16);

describe('Counter QR', () => {
  test('url ↔ token', () => {
    assert.equal(counterUrl(tok), `https://www.feyrn.de/s/${tok}`);
    assert.equal(parseCounterToken(counterUrl(tok)), tok);
    assert.equal(parseCounterToken(tok.toUpperCase()), tok);
    assert.equal(parseCounterToken(`${counterUrl(tok)}?ref=x`), tok);
    assert.equal(parseCounterToken('https://evil.example/s/zzz'), null);
  });
  test('counter tokens never look like deal/stamp/reward codes', () => {
    assert.equal(parseScanCode(tok), null);
  });
  test('new results have messages', () => {
    assert.match(stampScanMessage('no_card').hint, /Profil/);
    assert.match(stampScanMessage('too_far').title, /vor Ort/);
  });
});

describe('Member messages settings', () => {
  test('weekday picking respects the frequency', () => {
    assert.deepEqual(toggleDay([], 2, 'weekly_1'), [2]);
    assert.deepEqual(toggleDay([2], 5, 'weekly_1'), [5]);
    assert.deepEqual(toggleDay([2], 5, 'weekly_2'), [2, 5]);
    assert.deepEqual(toggleDay([2, 5], 6, 'weekly_2'), [5, 6]);
    assert.deepEqual(toggleDay([2, 5], 5, 'weekly_2'), [2]);
    assert.deepEqual(toggleDay([], 3, 'off'), []);
  });
  test('validation', () => {
    assert.equal(messageSettingsError('off', [], '23:00', ''), null);
    assert.match(messageSettingsError('weekly_2', [2], '18:00', '') ?? '', /zwei/);
    assert.match(messageSettingsError('weekly_1', [2], '22:00', '') ?? '', /9 und 21/);
    assert.match(messageSettingsError('weekly_1', [2], '18:00', 'hey') ?? '', /5 bis 140/);
    assert.equal(messageSettingsError('weekly_2', [2, 5], '18:00', 'Komm vorbei!'), null);
  });
});
