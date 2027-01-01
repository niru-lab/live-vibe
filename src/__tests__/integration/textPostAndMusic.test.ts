/// <reference types="node" />
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTextOnlyPost } from '@/lib/postMedia';

const read = (p: string) => readFileSync(p, 'utf8');

// Beta bugs 01.01.2027:
// 1. a text-only post showed a blank image box with the caption inside (empty <img> renders its alt text)
// 2. the music preview kept playing after posting / closing the music sheet
describe('Text-only posts', () => {
  test('a post without photo/video is recognised', () => {
    assert.equal(isTextOnlyPost({ media_url: '' }), true);
    assert.equal(isTextOnlyPost({ media_url: '   ' }), true);
    assert.equal(isTextOnlyPost({ media_url: null }), true);
    assert.equal(isTextOnlyPost(null), true);
    assert.equal(isTextOnlyPost({ media_url: 'https://x/y.jpg' }), false);
  });

  test('every place that renders post media handles text-only posts', () => {
    const renderers = [
      'src/components/feed/PostCard.tsx',
      'src/components/feed/PostDetailDialog.tsx',
      'src/components/profile/ProfilePostsGrid.tsx',
      'src/components/profile/FollowListDialog.tsx',
      'src/components/maps/VenueSheet.tsx',
      'src/components/maps/StuttgartMap.tsx',
      'src/pages/UserProfile.tsx',
      'src/pages/VenueProfile.tsx',
      'src/pages/VenueDashboard.tsx',
    ];
    for (const f of renderers) assert.ok(read(f).includes('isTextOnlyPost('), `${f} renders media without the text-only check`);
  });

  test('the feed card drops the image column for text-only posts', () => {
    const card = read('src/components/feed/PostCard.tsx');
    assert.ok(card.includes('{!textOnly && <div'));
  });
});

describe('Music preview stops', () => {
  const src = read('src/components/create/MusicSelector.tsx');
  test('on closing the sheet, removing the track, selecting, leaving the page and backgrounding the app', () => {
    assert.ok(src.includes('if (!open) stopPreview();'));
    assert.ok(/handleRemoveTrack = \(\) => \{\s*stopPreview\(\);/.test(src));
    assert.ok(/handleSelectTrack = \(track: MusicTrack\) => \{\s*stopPreview\(\);/.test(src));
    assert.ok(src.includes("document.addEventListener('visibilitychange', onHidden)"));
    assert.ok(/return \(\) => \{[\s\S]*stopPreview\(\);\s*\};\s*\}, \[stopPreview\]\);/.test(src), 'unmount must stop the preview');
  });
  test('after posting the music row closes, also when the first-post share sheet keeps the page open', () => {
    const create = read('src/pages/CreatePost.tsx');
    const i = create.indexOf('const wasFirstPost = isFirstPostPending;');
    assert.ok(i > 0 && create.slice(i, i + 300).includes('setOpenRow(null);'));
  });
});
