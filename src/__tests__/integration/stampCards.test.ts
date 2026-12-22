/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { clampStamps, formatStampCode, parseScanCode, stampCardHint, stampScanMessage, stampsLeft } from '../../lib/stampCards';

const hex = 'a'.repeat(64);

describe('Scanner: deal vs. Stempelkarte codes', () => {
  test('deal QR (64 hex) and deal backup code (6 chars) stay deals', () => {
    assert.deepEqual(parseScanCode(hex), { kind: 'deal', code: hex });
    assert.deepEqual(parseScanCode(' k7q-4m2 '), { kind: 'deal', code: 'K7Q4M2' });
  });
  test('stamp/reward QR: s/r + 64 hex', () => {
    assert.deepEqual(parseScanCode(`s${hex}`), { kind: 'stamp', code: `s${hex}` });
    assert.deepEqual(parseScanCode(`R${hex.toUpperCase()}`), { kind: 'stamp', code: `r${hex}` });
  });
  test('stamp/reward backup code: S/R + 6 chars, dashes ignored', () => {
    assert.deepEqual(parseScanCode('s7k-4qpx'), { kind: 'stamp', code: 'S7K4QPX' });
    assert.deepEqual(parseScanCode('R65 E9DN'), { kind: 'stamp', code: 'R65E9DN' });
  });
  test('6-char codes starting with S/R are still deal codes', () => {
    assert.deepEqual(parseScanCode('SK7Q4M'), { kind: 'deal', code: 'SK7Q4M' });
  });
  test('anything else is rejected', () => {
    assert.equal(parseScanCode('https://example.com'), null);
    assert.equal(parseScanCode('X7K4QPX'), null);
    assert.equal(parseScanCode(''), null);
  });
});

describe('Stempelkarte helpers', () => {
  test('format backup code for reading out', () => {
    assert.equal(formatStampCode('S7K4QPX'), 'S7K-4QPX');
  });
  test('stamp count is clamped to 3–20', () => {
    assert.equal(clampStamps(1), 3);
    assert.equal(clampStamps(25), 20);
    assert.equal(clampStamps(10), 10);
  });
  test('progress hint', () => {
    const base = { stamps: 7, stamps_required: 10, reward: '1 Drink gratis', reward_id: null, stamped_tonight: false, card_status: 'active' as const };
    assert.equal(stampsLeft(7, 10), 3);
    assert.equal(stampCardHint(base), 'Noch 3 Stempel bis: 1 Drink gratis');
    assert.match(stampCardHint({ ...base, stamped_tonight: true }), /Heute schon gestempelt/);
    assert.match(stampCardHint({ ...base, reward_id: 'x' }), /Belohnung bereit/);
  });
  test('unknown scan results fall back to "not found"', () => {
    assert.equal(stampScanMessage('nonsense').title, 'Unbekannter Code');
    assert.equal(stampScanMessage('stamped').ok, true);
    assert.equal(stampScanMessage('already_stamped').ok, false);
  });
});
