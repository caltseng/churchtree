'use strict';
const assert = require('node:assert/strict');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');

function audioUrl(song) {
  return catalog.audioUrl(song.id, data.delivery.songs.find((recording) => recording.sunoId === song.id).sha256);
}
audioUrl.checkPage = async function checkPage(page) {
  for (const mutate of [
    (input) => {
      input.delivery.songs.pop();
    },
    (input) => {
      input.delivery.songs[1].sunoId = input.delivery.songs[0].sunoId;
    },
    (input) => {
      input.delivery.songs[0].title = 'Incorrect title';
    },
    (input) => {
      input.delivery.songs[0].sha256 = 'stale?v=original';
    },
    (input) => {
      input.delivery.songs[0].sourceExport.sha256 = input.delivery.songs[0].sha256;
    },
    (input) => {
      input.delivery.songs[0].storageGeneration = input.playback.songs[0].storageGeneration;
    },
    (input) => {
      input.delivery.songs[0].metadata.albumArtist = 'wordmadefire';
    },
    (input) => {
      input.delivery.songs[0].audio.durationSeconds++;
    },
    (input) => {
      const replaced = input.delivery.songs.find((song) => song.artwork.action === 'approved-replacement');
      replaced.artwork.deliveryEmbeddedSha256 = replaced.artwork.originalEmbeddedSha256;
    },
  ]) {
    const invalid = structuredClone(data);
    mutate(invalid);
    assert.throws(() => catalog.validate(invalid));
  }
  assert.throws(() => catalog.audioUrl(data.songs[0].id, 'unreviewed'));
  const changedReceipt = structuredClone(data);
  changedReceipt.delivery.sourceExportReceipt.sha256 = '0'.repeat(64);
  changedReceipt.playback.sourceReceipt.sha256 = '0'.repeat(64);
  assert.throws(() => require('./build-fire.cjs')(changedReceipt), /Original Suno export receipt changed/);
  const records = await page.locator('[data-audio-url]').evaluateAll((buttons) =>
    buttons.map((button) => ({
      id: button.dataset.songId,
      version: button.dataset.audioVersion,
      url: button.dataset.audioUrl,
    })),
  );
  assert.equal(records.length, data.songs.length);
  for (const record of records) {
    const delivered = data.delivery.songs.find((song) => song.sunoId === record.id);
    assert.equal(record.version, delivered.sha256);
    assert.equal(record.url, catalog.audioUrl(record.id, delivered.sha256), 'Downloads use reviewed delivery bytes');
  }
};
module.exports = audioUrl;
