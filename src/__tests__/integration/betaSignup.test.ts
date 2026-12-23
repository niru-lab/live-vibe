/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBetaForm, betaSource } from '../../lib/betaSignup';

const ok = { firstName: 'Max', lastName: 'Muster', email: 'max@example.de', platform: 'ios' as const, consent: true };

describe('Beta sign-up form', () => {
  test('valid form has no errors', () => assert.deepEqual(validateBetaForm(ok), {}));
  test('every field is required, consent too', () => {
    const e = validateBetaForm({ firstName: ' ', lastName: '', email: 'kein-at', platform: null, consent: false });
    assert.deepEqual(Object.keys(e).sort(), ['consent', 'email', 'firstName', 'lastName', 'platform']);
  });
  test('source tag from ?ref / utm_source, sanitised', () => {
    assert.equal(betaSource('?ref=Instagram'), 'instagram');
    assert.equal(betaSource('?utm_source=club<script>'), 'clubscript');
    assert.equal(betaSource(''), null);
  });
});
