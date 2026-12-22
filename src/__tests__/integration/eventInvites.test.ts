/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEventInvites, inviteToastText } from '../../lib/eventInvites';

describe('Event invitations', () => {
  test('one blocked guest does not take the others down', async () => {
    const saved: string[] = [];
    const r = await sendEventInvites('e1', ['a', 'b', 'blocked', 'c'], async (row) => {
      if (row.user_id === 'blocked') return { error: { message: 'new row violates row-level security policy' } };
      saved.push(row.user_id); return { error: null };
    });
    assert.deepEqual(saved.sort(), ['a', 'b', 'c']);
    assert.deepEqual(r, { sent: 3, failed: 1, total: 4 });
    assert.match(inviteToastText(r), /3 von 4 Einladungen verschickt – 1 Person konnte nicht/);
  });
  test('thrown network errors count as failed, duplicates are sent once', async () => {
    let calls = 0;
    const r = await sendEventInvites('e1', ['a', 'a', 'x'], async (row) => { calls++; if (row.user_id === 'x') throw new Error('offline'); return { error: null }; });
    assert.equal(calls, 2);
    assert.deepEqual(r, { sent: 1, failed: 1, total: 2 });
  });
  test('texts', () => {
    assert.equal(inviteToastText({ sent: 0, failed: 0, total: 0 }), 'Dein Event ist jetzt live.');
    assert.equal(inviteToastText({ sent: 1, failed: 0, total: 1 }), 'Dein Event ist live. 1 Einladung verschickt!');
    assert.match(inviteToastText({ sent: 0, failed: 2, total: 2 }), /konnten nicht verschickt werden/);
  });
});
