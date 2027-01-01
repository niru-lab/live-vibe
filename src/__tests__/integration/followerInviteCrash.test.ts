/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bug 01.01.2027: selecting a follower to invite in "Event erstellen" crashed the app ("Etwas ist schiefgelaufen").
// A Radix <Checkbox> (a button with a hidden form input) sat inside the clickable row button. Inside the event <form>
// its hidden input re-fired the click on every change → endless toggle → "Maximum update depth exceeded".
describe('Follower invite list in the event form', () => {
  const src = readFileSync('src/components/create/FollowerInviteSelector.tsx', 'utf8');
  test('no interactive checkbox nested inside the row button', () => {
    assert.ok(!src.includes("from '@/components/ui/checkbox'"));
    assert.ok(!/<Checkbox[\s/>]/.test(src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')));
    assert.ok(src.includes('aria-pressed={selectedIds.includes(follower.id)}'));
  });
  test('followers without a display name do not crash search or the list', () => {
    assert.ok(!/f\.display_name\.toLowerCase\(\)/.test(src));
    assert.ok(!/follower\.display_name\.charAt/.test(src));
  });
});
