/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { hasPasswordLogin, isDeleteSuccess, isDeleteWordConfirmed } from '../../lib/accountDeletion';

describe('Account deletion', () => {
  test('Google/Apple accounts have no password → word confirmation', () => {
    assert.equal(hasPasswordLogin({ app_metadata: { provider: 'google', providers: ['google'] }, identities: [{ provider: 'google' }] }), false);
    assert.equal(hasPasswordLogin({ app_metadata: { provider: 'apple', providers: ['apple'] } }), false);
  });
  test('email accounts (also email + Google linked) confirm with password', () => {
    assert.equal(hasPasswordLogin({ app_metadata: { provider: 'email', providers: ['email'] } }), true);
    assert.equal(hasPasswordLogin({ app_metadata: { providers: ['google'] }, identities: [{ provider: 'google' }, { provider: 'email' }] }), true);
  });
  test('confirm word', () => {
    assert.equal(isDeleteWordConfirmed(' löschen '), true);
    assert.equal(isDeleteWordConfirmed('LOESCHEN'), true);
    assert.equal(isDeleteWordConfirmed('lösch'), false);
  });
  test('server answer: success (deployed today) and deleted (new) both count', () => {
    assert.equal(isDeleteSuccess({ success: true }), true);
    assert.equal(isDeleteSuccess({ success: true, deleted: true }), true);
    assert.equal(isDeleteSuccess({ error: 'Löschung fehlgeschlagen' }), false);
    assert.equal(isDeleteSuccess(null), false);
  });
});
