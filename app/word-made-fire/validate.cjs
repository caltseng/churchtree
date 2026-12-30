'use strict';
const { bookKey } = require('./books.js');
const text = (value) => typeof value === 'string' && !!value.trim();
const positive = (value) => Number.isSafeInteger(value) && value > 0;
function validReference(ref) {
  return (
    ref &&
    typeof ref.book === 'string' &&
    /^[1-3]?\s*[A-Za-z]+(?: [A-Za-z]+)*$/.test(ref.book) &&
    positive(ref.chapter) &&
    ((ref.start === null && ref.end === null) || (positive(ref.start) && positive(ref.end) && ref.end >= ref.start))
  );
}
function sameReference(a, b) {
  return bookKey(a.book) === bookKey(b.book) && a.chapter === b.chapter && a.start === b.start && a.end === b.end;
}
module.exports = function validate(data) {
  const { providerUrl, songUrl, styleKey } = require('./catalog.js');
  if (!providerUrl(data.playlistUrl, 'playlist') || !Array.isArray(data.songs)) throw Error('Invalid catalog source');
  const ids = new Set();
  const playback = data.playback;
  if (
    !playback ||
    playback.schemaVersion !== 1 ||
    playback.identityKey !== 'sunoId' ||
    playback.playlistUrl !== data.playlistUrl ||
    playback.bucket !== 'stoked-516418-word-made-fire-media' ||
    !Array.isArray(playback.songs) ||
    playback.songs.length !== data.songs.length ||
    new Set(playback.songs.map((song) => song.sunoId)).size !== playback.songs.length
  )
    throw Error('Invalid playback inventory');
  if (!Array.isArray(data.requests)) throw Error('Invalid owner requests');
  const requestIds = new Set();
  for (const request of data.requests) {
    if (
      !positive(request.id) ||
      requestIds.has(request.id) ||
      !validReference(request.reference) ||
      request.reference.start === null ||
      !['NIV', 'ESV', 'NKJV'].includes(request.translation) ||
      ![request.inspiration, request.descriptors].every(text)
    )
      throw Error('Invalid owner request');
    requestIds.add(request.id);
  }
  for (const song of data.songs) {
    songUrl(song.id);
    if (
      ids.has(song.id) ||
      !text(song.title) ||
      !Array.isArray(song.references) ||
      !Array.isArray(song.styles) ||
      !text(song.mappingEvidence) ||
      !song.styles.every((style) => text(style) && styleKey(style) !== '__unknown') ||
      ![null, 'suno'].includes(song.embed)
    )
      throw Error('Invalid catalog song: ' + song.id);
    ids.add(song.id);
    if (song.artwork === null) {
      if (!text(song.artworkGap)) throw Error('Missing artwork gap evidence: ' + song.id);
    } else if (
      !song.artwork ||
      !(
        song.artwork.sourceUrl === 'https://cdn2.suno.ai/image_large_' + song.id + '.jpeg' ||
        (/^https:\/\/cdn2\.suno\.ai\/image_large_ast_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpeg$/.test(
          song.artwork.sourceUrl,
        ) &&
          song.artwork.sourceSongUrl === songUrl(song.id))
      ) ||
      !/^[a-f0-9]{64}$/.test(song.artwork.sha256)
    )
      throw Error('Invalid or mismatched Suno artwork: ' + song.id);
    for (const ref of song.references) {
      if (!validReference(ref)) throw Error('Invalid Bible reference: ' + song.id);
    }
    const recording = playback.songs.find((recording) => recording.sunoId === song.id);
    if (
      !recording ||
      !positive(recording.bytes) ||
      !/^[a-f0-9]{64}$/.test(recording.sha256) ||
      !/^\d+$/.test(recording.storageGeneration) ||
      !Number.isFinite(recording.audio?.durationSeconds) ||
      recording.audio.durationSeconds <= 0
    )
      throw Error('Mismatched playback mapping: ' + song.id);
    if (song.requestId !== undefined) {
      const request = data.requests.find((request) => request.id === song.requestId);
      if (
        !request ||
        !song.references.some((ref) => sameReference(ref, request.reference)) ||
        data.requests.filter((other) => sameReference(other.reference, request.reference)).length !== 1
      )
        throw Error('Ambiguous or unsupported owner mapping: ' + song.id);
    }
  }
  return require('./validate-delivery.cjs')(data);
};
