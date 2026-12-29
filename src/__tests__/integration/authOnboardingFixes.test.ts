/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { otpErrorMessage } from '../../lib/otpErrors';
import { venueCategoryFor } from '../../lib/venueCategory';

describe('OTP errors in German', () => {
  test('login with an unknown number explains what to do', () => {
    assert.match(otpErrorMessage('Signups not allowed for otp', 'phone', 'login'), /noch kein Konto/);
    assert.match(otpErrorMessage('Signups not allowed for otp', 'email', 'login'), /Kein Konto mit dieser E-Mail/);
  });
  test('phone sign-up without SMS provider', () => {
    assert.match(otpErrorMessage('Signups not allowed for otp', 'phone', 'register'), /SMS-Anmeldung/);
    assert.match(otpErrorMessage('Unsupported phone provider', 'phone', 'register'), /SMS-Anmeldung/);
  });
  test('rate limit and unknown errors never show raw text', () => {
    assert.match(otpErrorMessage('For security purposes, you can only request this after 42 seconds', 'email', 'login'), /Zu viele Versuche/);
    assert.equal(otpErrorMessage('boom', 'email', 'register'), 'Das hat nicht geklappt. Bitte versuch es nochmal.');
  });
});

describe('Venue category for the DB check', () => {
  test('allowed values pass, the finer onboarding types become other', () => {
    for (const v of ['bar', 'club', 'cafe']) assert.equal(venueCategoryFor(v), v);
    for (const v of ['studio', 'sport_crew', 'event_crew', 'other', '', null]) assert.equal(venueCategoryFor(v), 'other');
  });
});
