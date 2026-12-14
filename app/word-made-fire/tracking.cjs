const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const data = require('./data.cjs');
const videos = require('./videos.json');

const statePath = path.join(__dirname, 'tracking.json');
const viewPath = path.join(__dirname, '../../docs/word-made-fire-tracking.md');
const sha = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reelUrl = /^https:\/\/www\.instagram\.com\/wordmadefire\/reel\/[A-Za-z0-9_-]+\/$/;
const mediaPrefix = 'https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/';

function read(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function validate(state, catalog = data, videoList = videos) {
  assert.equal(state.schemaVersion, 1);
  const { playlist, recordings } = state;
  assert.equal(playlist.url, catalog.playlistUrl);
  assert.ok(Number.isFinite(Date.parse(playlist.checkedAt)), 'Playlist check date required');
  assert.equal(playlist.songIds.length, playlist.reportedTotal, 'Incomplete playlist snapshot');
  assert.equal(new Set(playlist.songIds).size, playlist.reportedTotal, 'Duplicate playlist UUID');
  assert.ok(playlist.pages.length && playlist.pages.every((page) => sha.test(page.sha256)));
  assert.equal(
    playlist.pages.reduce((sum, page) => sum + page.count, 0),
    playlist.reportedTotal,
  );
  assert.equal(new Set(recordings.map((row) => row.songId)).size, recordings.length);
  const known = new Set(recordings.map((row) => row.songId));
  assert.ok(
    playlist.songIds.every((id) => known.has(id)),
    'Untracked playlist UUID',
  );
  assert.ok(
    catalog.songs.every((song) => known.has(song.id)),
    'Untracked website UUID',
  );
  const permalinks = new Set();
  for (const row of recordings) {
    assert.ok(uuid.test(row.songId) && row.title && Array.isArray(row.blockers));
    assert.ok(['active', 'blocked', 'retired'].includes(row.state));
    const member = playlist.songIds.includes(row.songId);
    const song = catalog.songs.find((entry) => entry.id === row.songId);
    assert.equal(member, row.state !== 'retired', 'Retirement disagrees with complete playlist');
    assert.equal(Boolean(song), row.state === 'active', 'Website state disagrees with catalog');
    if (row.state === 'blocked') assert.ok(row.blockers.length, 'Blocked recording needs a reason');
    if (song) {
      assert.ok(catalog.playback.songs.some((entry) => entry.sunoId === row.songId));
      assert.ok(catalog.delivery.songs.some((entry) => entry.sunoId === row.songId));
    }
    for (const reel of row.reels) {
      assert.ok(
        Object.keys(reel).every((key) =>
          [
            'permalink',
            'status',
            'videoSha256',
            'videoUrl',
            'posterSha256',
            'protected',
            'evidence',
            'publicationEvidence',
          ].includes(key),
        ),
        'Use public-only Reel receipts, not private journals',
      );
      assert.ok(reelUrl.test(reel.permalink) && !permalinks.has(reel.permalink), 'Invalid/duplicate Reel');
      permalinks.add(reel.permalink);
      assert.ok(['published-verified', 'deleted-verified', 'unknown'].includes(reel.status));
      assert.ok(sha.test(reel.videoSha256), 'Reel must identify its matching video');
      assert.ok(
        reel.videoUrl.startsWith(mediaPrefix + row.songId + '/') &&
          reel.videoUrl.endsWith('.mp4?v=' + reel.videoSha256),
        'Reel video must match the recording UUID and digest',
      );
      if (reel.posterSha256 !== undefined) assert.ok(sha.test(reel.posterSha256));
      for (const evidence of [reel.evidence, ...(reel.publicationEvidence ? [reel.publicationEvidence] : [])]) {
        assert.ok(evidence && sha.test(evidence.receiptSha256), 'Publication receipt required');
        assert.ok(Object.keys(evidence).every((key) => ['receiptSha256', 'locator'].includes(key)));
        assert.ok(evidence.locator && !/[\\:\r\n]/.test(evidence.locator) && !evidence.locator.startsWith('/'));
      }
      if (reel.protected) assert.notEqual(reel.status, 'deleted-verified', 'Protected Reel cannot be deleted');
    }
    for (const video of videoList.filter((entry) => entry.songId === row.songId)) {
      assert.ok(song, 'Retired/blocked recording has an active video');
      assert.ok(video.src.startsWith(mediaPrefix + row.songId + '/'));
    }
  }
  return state;
}

function mergeReel(state, receipt) {
  assert.ok(Object.keys(receipt).every((key) => ['songId', 'reel'].includes(key)));
  const row = state.recordings.find((entry) => entry.songId === receipt.songId);
  assert.ok(row, 'Unknown recording UUID');
  const old = row.reels.find((entry) => entry.permalink === receipt.reel.permalink);
  if (old) {
    assert.equal(old.videoSha256, receipt.reel.videoSha256, 'A permalink cannot change recording media');
    assert.ok(!old.protected || receipt.reel.status !== 'deleted-verified', 'Protected Reel cannot be deleted');
    assert.ok(
      old.status !== 'deleted-verified' || receipt.reel.status === 'deleted-verified',
      'Do not replace a deletion receipt with stale publication evidence',
    );
    const publicationEvidence = old.publicationEvidence || old.evidence;
    Object.assign(old, receipt.reel, {
      protected: Boolean(old.protected || receipt.reel.protected),
      publicationEvidence,
    });
  } else row.reels.push(receipt.reel);
  validate(state);
}

function render(state, catalog = data, videoList = videos) {
  validate(state, catalog, videoList);
  const cell = (text) => String(text).replaceAll('|', '&#124;').replaceAll('\n', ' ');
  const link = (label, url) => `[${label}](${url})`;
  const lines = [
    '# Word Made Fire tracking matrix',
    '',
    'Recording UUID is the identity; similarly titled recordings are never merged.',
    `Suno is authoritative for active website membership. Complete [playlist](${state.playlist.url}) checked ${state.playlist.checkedAt}: **${state.playlist.reportedTotal} unique recordings**.`,
    '',
    'Website columns describe the checked-in catalog, not an unverified deployment. Blocked means unfinished, not available. Retired media stays immutable and linked below; website retirement never authorizes Instagram deletion.',
    'Instagram retirement policy: keep matching Reels online as historical posts when songs leave the playlist or website. Do not request deletion approval during ordinary refreshes.',
    'Reel publication requires a matching immutable video and a publication receipt. Deleted originals remain in history. Unknown means no verified receipt, not proof of absence.',
    '',
    '| Recording / Suno | Website song / audio | Website video / poster | Instagram Reels | Dependencies / history |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const row of state.recordings) {
    const delivery = catalog.delivery.songs.find((song) => song.sunoId === row.songId);
    const video = videoList.find((entry) => entry.songId === row.songId);
    const source = link(cell(row.title), 'https://suno.com/song/' + row.songId);
    const audio = delivery ? mediaPrefix + row.songId + '/audio.mp3?v=' + delivery.sha256 : row.retained?.audioUrl;
    const songCell =
      row.state === 'active'
        ? `active / ${link('site', 'https://main-branch.com/word-made-fire/')} / ${link('MP3', audio)}`
        : row.state + (audio ? ` / retained ${link('MP3', audio)}` : '');
    const asset = video || row.retained?.video;
    const videoCell = asset
      ? `${video ? 'active' : 'retained, inactive'} / ${link('video', asset.src)} / ${link('poster', asset.poster)}`
      : 'blocked / unavailable';
    const reels = row.reels.length
      ? row.reels
          .map((reel) => {
            const protection = reel.protected ? ' (protected space original)' : '';
            const currentVideo = video && reel.videoUrl === video.src ? ' (current website video)' : '';
            return `${link(reel.status, reel.permalink)}${protection}${currentVideo}`;
          })
          .join('<br>')
      : 'unknown / no publication receipt';
    const membership = row.state === 'retired' ? 'removed from playlist' : 'playlist member';
    const dependencies = cell([...row.blockers, ...(row.history || [])].join(' ')) || '-';
    const recordingCell = `${source}<br>\`${row.songId}\`<br>${membership}`;
    lines.push(`| ${recordingCell} | ${songCell} | ${videoCell} | ${reels} | ${dependencies} |`);
  }
  lines.push(
    '',
    '## Updating this matrix',
    '',
    'Maintain `app/word-made-fire/tracking.json`; do not edit this generated view. The JSON preserves full video/poster digests, public receipt locators, prior Reel identities and retirement history. Playlist evidence stores page counts and captured-page SHA-256, never lyrics or private journals.',
    '',
    'Run `node app/word-made-fire/tracking.cjs --write` after catalog or tracking changes. Run without arguments to reject a stale view or inconsistent status.',
    '',
    'For a confirmed Instagram outcome, supply a public-only JSON receipt containing `songId` and `reel` (same shape as an existing tracking Reel):',
    '',
    '```sh',
    'node app/word-made-fire/tracking.cjs --import-instagram <public-receipt.json>',
    '```',
    '',
    'Include the exact permalink, matching immutable video URL/SHA-256, optional poster SHA-256, status, and evidence (source receipt SHA-256 plus entry/event locator). Verify publication/deletion in the ordinary Instagram UI first. This command records evidence only; it never posts or deletes. It rejects protected deletions, media reassignment, and stale publication receipts over verified deletions. Never commit private journals, local paths, credentials, or lyrics.',
    '',
  );
  return lines.join('\n');
}

if (require.main === module) {
  const state = read(statePath);
  const args = process.argv.slice(2);
  if (args[0] === '--import-instagram' && args.length === 2) {
    mergeReel(state, read(path.resolve(args[1])));
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
    fs.writeFileSync(viewPath, render(state));
  } else if (args.length === 1 && args[0] === '--write') {
    fs.writeFileSync(viewPath, render(state));
  } else {
    assert.equal(args.length, 0, 'Use --write or --import-instagram <public-receipt.json>');
    assert.equal(fs.readFileSync(viewPath, 'utf8').replaceAll('\r\n', '\n'), render(state), 'Tracking view is stale');
    console.log('Word Made Fire tracking matrix is consistent.');
  }
}

module.exports = { validate, mergeReel, render };
