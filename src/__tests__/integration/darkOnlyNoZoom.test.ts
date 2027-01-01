/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { weeklyGainFrom } from '@/hooks/useBadgeSystem';

const read = (p: string) => readFileSync(p, 'utf8');

// Beta feedback 01.01.2027: light mode removed, page zoom on the map search, fake weekly points.
describe('Dark only', () => {
  test('the page starts dark and ignores an old light-mode choice', () => {
    const html = read('index.html');
    assert.ok(html.includes("root.classList.add('dark')"));
    assert.ok(!html.includes("|| 'light'"));
  });
  test('no light design is left in the styles or components', () => {
    const css = read('src/index.css');
    assert.ok(!css.includes('html:not(.dark)'));
    assert.ok(!css.includes('#FFFBF8'));
    assert.ok(!css.includes('Light mode'));
    for (const f of ['src/components/CategorySwitcher.tsx', 'src/components/messaging/SendMessageDialog.tsx',
      'src/components/reviews/OpenReviewsCard.tsx', 'src/components/events/EventHeroCard.tsx', 'src/pages/Reviews.tsx', 'src/pages/Events.tsx']) {
      const src = read(f);
      assert.ok(!src.includes('dark:'), `${f} still has light/dark variants`);
      assert.ok(!/#FBEBDD|#FF5C00|bg-gray-100|text-gray-900/.test(src), `${f} still has a light color`);
    }
  });
  test('there is no light-mode switch in the settings', () => {
    const settings = read('src/components/profile/ProfileSettings.tsx');
    assert.ok(!settings.includes('Dark Mode'));
    assert.ok(!settings.includes('Darstellung'));
  });
  test('iOS system UI (status bar, keyboard) is dark and there is no white flash', () => {
    assert.ok(/<key>UIUserInterfaceStyle<\/key>\s*<string>Dark<\/string>/.test(read('ios/App/App/Info.plist')));
    assert.ok(read('capacitor.config.ts').includes("backgroundColor: '#0A0A0F'"));
  });
});

describe('No page zoom on iOS', () => {
  test('the web view never zooms or shifts sideways (maps zoom inside the page)', () => {
    const swift = read('ios/App/App/FeyrnGeofence.swift');
    assert.ok(swift.includes('func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }'));
    assert.ok(swift.includes('scrollView.delegate = noZoom'));
    assert.ok(swift.includes('scrollView.contentOffset.x = 0'));
  });
  test('viewport and 16 px input rule stay in place', () => {
    assert.ok(read('index.html').includes('maximum-scale=1.0, user-scalable=no'));
    assert.ok(read('src/index.css').includes('font-size: max(16px, 1em) !important'));
  });
});

describe('Achievements show real numbers only', () => {
  test('weekly points come from the ledger, never random', () => {
    assert.equal(weeklyGainFrom([{ delta: 10 }, { delta: 25 }, { delta: -5 }]), 30);
    assert.equal(weeklyGainFrom([]), 0);
    assert.equal(weeklyGainFrom([{ delta: -20 }]), 0);
    assert.ok(!read('src/hooks/useBadgeSystem.ts').includes('Math.random'));
  });
  test('no fake login streak; days on Feyrn instead', () => {
    const view = read('src/components/profile/AchievementsView.tsx');
    assert.ok(!view.includes('Streak aktiv'));
    assert.ok(view.includes('Dabei bei Feyrn'));
  });
});
