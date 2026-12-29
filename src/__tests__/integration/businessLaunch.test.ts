/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isBusinessOpen } from '../../lib/businessLaunch';

describe('Feyrn for Business: under construction on the published site', () => {
  test('published hosts show the under-construction page', () => {
    for (const host of ['www.feyrn.de', 'feyrn.de', 'www-feyrn-de.lovable.app', 'project--9f6d8b6f-42e5-46a3-b92c-0b1a93b59e9d.lovable.app', 'id-preview--x.evil.com']) {
      assert.equal(isBusinessOpen(host), false, host);
    }
  });

  test('preview hosts stay open so work can continue', () => {
    for (const host of [
      'id-preview--9f6d8b6f-42e5-46a3-b92c-0b1a93b59e9d.lovable.app',
      'id-preview-6--9f6d8b6f-42e5-46a3-b92c-0b1a93b59e9d.lovable.app',
      'preview--www-feyrn-de.lovable.app',
      '9f6d8b6f-42e5-46a3-b92c-0b1a93b59e9d.lovableproject.com',
      'localhost',
    ]) {
      assert.equal(isBusinessOpen(host), true, host);
    }
  });
});

import { showWebComingSoon } from '../../lib/businessLaunch';

describe('Web app: "bald verfügbar" on the published site', () => {
  test('published browsers see the coming-soon page on app pages', () => {
    for (const path of ['/', '/feed', '/auth', '/events/123', '/unternehmen', '/blog']) {
      assert.equal(showWebComingSoon(path, 'www.feyrn.de'), true, path);
    }
  });

  test('beta, legal, unsubscribe, reset and native sign-in stay reachable', () => {
    for (const path of ['/beta', '/beta/', '/impressum', '/datenschutz', '/konto-loeschen', '/unsubscribe', '/reset-password', '/native-auth', '/business', '/business/plans']) {
      assert.equal(showWebComingSoon(path, 'www.feyrn.de'), false, path);
    }
  });

  test('previews and the native app stay fully open', () => {
    assert.equal(showWebComingSoon('/feed', 'localhost'), false);
    assert.equal(showWebComingSoon('/feed', 'id-preview--9f6d8b6f-42e5-46a3-b92c-0b1a93b59e9d.lovable.app'), false);
    assert.equal(showWebComingSoon('/feed', 'www.feyrn.de', true), false);
  });
});
