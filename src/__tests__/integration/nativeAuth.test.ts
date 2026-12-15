import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { challengeFor, createVerifier, isNativeAuthCallback, isSocialProvider, isValidChallenge } from '@/lib/nativeAuth';

test('verifier/challenge match the SQL side (sha256 → base64url, 43 chars)', async () => {
  for (let i = 0; i < 20; i++) {
    const v = createVerifier();
    assert.match(v, /^[A-Za-z0-9_-]{43}$/);
    const c = await challengeFor(v);
    assert.equal(c, createHash('sha256').update(v).digest('base64url'));
    assert.ok(isValidChallenge(c));
  }
});

test('input guards', () => {
  assert.ok(isSocialProvider('apple') && isSocialProvider('google'));
  assert.ok(!isSocialProvider('github') && !isSocialProvider(null));
  assert.ok(!isValidChallenge('short') && !isValidChallenge(null) && !isValidChallenge('a'.repeat(42) + '!'));
  assert.ok(isNativeAuthCallback('de.feyrn.app://login-callback?ok=1'));
  assert.ok(!isNativeAuthCallback('https://evil.example/login-callback') && !isNativeAuthCallback(undefined));
});
