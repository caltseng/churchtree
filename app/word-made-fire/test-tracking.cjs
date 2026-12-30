const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate, mergeReel, render } = require('./tracking.cjs');
const saved = require('./tracking.json');
const copy = () => structuredClone(saved);

test('tracking requires complete unique playlist evidence and explicit blocked dependencies', () => {
  for (const mutate of [
    (state) => state.playlist.songIds.pop(),
    (state) => (state.playlist.songIds[1] = state.playlist.songIds[0]),
    (state) => state.recordings.splice(0, 1),
    (state) => (state.recordings.find((row) => row.state === 'active').state = 'retired'),
  ]) {
    const state = copy();
    mutate(state);
    assert.throws(() => validate(state));
  }
  const state = copy();
  const row = state.recordings.find((entry) => entry.state === 'active');
  row.state = 'blocked';
  row.blockers = [];
  const catalog = structuredClone(require('./data.cjs'));
  catalog.songs = catalog.songs.filter((song) => song.id !== row.songId);
  const videos = require('./videos.json').filter((video) => video.songId !== row.songId);
  assert.throws(() => validate(state, catalog, videos), /Blocked recording needs a reason/);
  row.blockers.push('Owner export and reviewed preview pending.');
  assert.doesNotThrow(() => validate(state, catalog, videos));
});

test('publication requires matching recording media and a located receipt', () => {
  for (const mutate of [
    (reel) => delete reel.evidence,
    (reel) => (reel.videoSha256 = 'unverified'),
    (reel) => (reel.videoUrl = reel.videoUrl.replace(/songs\/[^/]+/, 'songs/other-recording')),
    (reel) => (reel.evidence.locator = 'C:\\private\\journal.json'),
    (reel) => (reel.filePath = 'C:\\private\\video.mp4'),
  ]) {
    const state = copy();
    mutate(state.recordings.find((row) => row.reels.length).reels[0]);
    assert.throws(() => validate(state));
  }
});

test('receipt import preserves deleted history and explicitly protected originals', () => {
  const state = copy();
  const row = state.recordings.find((entry) => entry.reels.some((reel) => reel.protected));
  const protectedReel = row.reels.find((reel) => reel.protected);
  assert.throws(() => {
    mergeReel(state, {
      songId: row.songId,
      reel: { ...protectedReel, status: 'deleted-verified' },
    });
  });
  const ordinary = state.recordings.find((entry) => entry.reels.some((reel) => !reel.protected));
  const reel = structuredClone(ordinary.reels.find((entry) => !entry.protected));
  mergeReel(state, { songId: ordinary.songId, reel: { ...reel, status: 'deleted-verified' } });
  assert.throws(() => {
    mergeReel(state, { songId: ordinary.songId, reel: { ...reel, status: 'published-verified' } });
  });
});

test('receipt import rejects a changed digest for an existing permalink', () => {
  const state = copy();
  const songId = '00000000-0000-4000-8000-000000000001';
  const videoUrl = `https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/${songId}/video.mp4`;
  const receipt = (videoSha256) => ({
    songId,
    reel: {
      permalink: 'https://www.instagram.com/wordmadefire/reel/SyntheticDigestFixture/',
      status: 'published-verified',
      videoSha256,
      videoUrl: `${videoUrl}?v=${videoSha256}`,
      evidence: { receiptSha256: 'c'.repeat(64), locator: 'fixture/receipt' },
    },
  });
  const original = receipt('a'.repeat(64));
  const replacement = receipt('b'.repeat(64));
  state.recordings.push({ songId, title: 'Synthetic recording', state: 'retired', blockers: [], reels: [] });
  mergeReel(structuredClone(state), structuredClone(replacement));
  mergeReel(state, structuredClone(original));
  mergeReel(state, original);
  assert.throws(() => mergeReel(state, replacement), /A permalink cannot change recording media/);
});

test('human view preserves inactive media, multiple Reels and honest unfinished states', () => {
  const state = copy();
  const view = render(state);
  assert.match(view, /retained, inactive/);
  assert.match(view, /protected space original/);
  assert.match(view, /unknown \/ no publication receipt/);
  for (const row of state.recordings) {
    assert.ok(view.includes(row.songId));
    for (const reel of row.reels) assert.ok(view.includes(reel.permalink));
  }
});
