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

import { ONBOARDING_TOTAL, canProceedStep, joinAnswers, resumeStep, splitAnswers, type OnboardingAnswers } from '../../lib/onboardingSteps';

describe('User onboarding: 7 steps, multi-select everywhere', () => {
  const empty: OnboardingAnswers = { birthdate: '', cities: [], venueTypes: [], genres: [], weekendTypes: [], drinks: [], frequency: [], days: [], budget: [] };
  const full: OnboardingAnswers = {
    birthdate: '22', cities: ['Aalen', 'Ulm'], venueTypes: ['Club', 'Bar'], genres: ['Techno', 'House'],
    weekendTypes: ['Club bis der Beat aufhört', 'Konzert oder Live-Event'], drinks: ['Bier', 'Gin Tonic'],
    frequency: ['Selten', 'Jedes Wochenende'], days: ['Fr', 'Sa'], budget: ['bis 20 €', '20–50 €'],
  };

  test('7 steps', () => assert.equal(ONBOARDING_TOTAL, 7));
  test('step 1 needs age and a valid name', () => {
    assert.equal(canProceedStep(1, full, true), true);
    assert.equal(canProceedStep(1, full, false), false);
    assert.equal(canProceedStep(1, { ...full, birthdate: '' }, true), false);
  });
  test('every multi-select step accepts several answers and needs at least one', () => {
    for (const step of [2, 3, 4, 5, 6]) {
      assert.equal(canProceedStep(step, full, true), true, `step ${step} with several`);
      assert.equal(canProceedStep(step, empty, true), false, `step ${step} empty`);
    }
    assert.equal(canProceedStep(4, { ...full, drinks: [] }, true), false);
    assert.equal(canProceedStep(5, { ...full, days: [] }, true), false);
    assert.equal(canProceedStep(7, empty, true), true);
  });
  test('answers round-trip through the text columns', () => {
    assert.equal(joinAnswers(full.drinks), 'Bier, Gin Tonic');
    assert.equal(joinAnswers([]), null);
    assert.deepEqual(splitAnswers(joinAnswers(full.budget)), full.budget);
    assert.deepEqual(splitAnswers('Cocktails'), ['Cocktails']);
    assert.deepEqual(splitAnswers(null), []);
  });
  test('resume: new steps continue, old 13-step progress maps onto the new flow', () => {
    assert.equal(resumeStep(0), 1);
    assert.equal(resumeStep(null), 1);
    assert.equal(resumeStep(3), 4);
    assert.equal(resumeStep(6), 7);
    assert.equal(resumeStep(8), 5);
    assert.equal(resumeStep(12), 7);
  });
});
