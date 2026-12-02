'use strict';
const { bookKey } = require('./books.js');
function validReference(ref) {
  return (
    ref &&
    typeof ref.book === 'string' &&
    /^[1-3]?\s*[A-Za-z]+(?: [A-Za-z]+)*$/.test(ref.book) &&
    Number.isInteger(ref.chapter) &&
    ref.chapter > 0 &&
    ((ref.start === null && ref.end === null) ||
      (Number.isInteger(ref.start) && ref.start > 0 && Number.isInteger(ref.end) && ref.end >= ref.start))
  );
}
function sameReference(a, b) {
  return bookKey(a.book) === bookKey(b.book) && a.chapter === b.chapter && a.start === b.start && a.end === b.end;
}
function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
module.exports = function validate(data) {
  const { providerUrl, songUrl, audioUrl, referenceLabel } = require('./catalog.js');
  if (
    !providerUrl(data.playlistUrl, 'playlist') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.verifiedOn) ||
    !Array.isArray(data.songs)
  )
    throw Error('Invalid catalog source');
  if (
    typeof data.verifiedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.verifiedAt) ||
    !Number.isFinite(Date.parse(data.verifiedAt)) ||
    data.verifiedAt.slice(0, 10) !== data.verifiedOn
  )
    throw Error('Invalid catalog retrieval time');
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
  const delivery = data.delivery;
  if (
    !delivery ||
    delivery.schemaVersion !== 1 ||
    delivery.sourceExportReceipt?.file !== 'word-made-fire/playback.json' ||
    !validHash(delivery.sourceExportReceipt.sha256) ||
    !validHash(delivery.candidateManifestSha256) ||
    delivery.publishedManifest?.url !== 'https://storage.googleapis.com/' + playback.bucket + '/manifest.json' ||
    !/^\d+$/.test(delivery.publishedManifest.generation) ||
    !validHash(delivery.publishedManifest.sha256) ||
    !Array.isArray(delivery.songs) ||
    delivery.songs.length !== data.songs.length ||
    new Set(delivery.songs.map((song) => song.sunoId)).size !== delivery.songs.length
  )
    throw Error('Invalid delivery inventory');
  if (
    !Array.isArray(data.requests) ||
    !Array.isArray(data.productionBrief) ||
    !data.productionBrief.length ||
    data.productionBrief.some((text) => typeof text !== 'string' || !text.trim()) ||
    typeof data.requestSource !== 'string' ||
    !data.requestSource.trim()
  )
    throw Error('Invalid owner brief');
  const requestIds = new Set();
  for (const request of data.requests) {
    if (
      !Number.isInteger(request.id) ||
      request.id < 1 ||
      requestIds.has(request.id) ||
      !validReference(request.reference) ||
      request.reference.start === null ||
      !['NIV', 'ESV', 'NKJV'].includes(request.translation) ||
      ['suggestedTitle', 'inspiration', 'descriptors'].some(
        (key) => typeof request[key] !== 'string' || !request[key].trim(),
      )
    )
      throw Error('Invalid owner request');
    requestIds.add(request.id);
  }
  for (const song of data.songs) {
    songUrl(song.id);
    if (
      ids.has(song.id) ||
      typeof song.title !== 'string' ||
      !song.title.trim() ||
      !Array.isArray(song.references) ||
      !Array.isArray(song.styles) ||
      typeof song.mappingEvidence !== 'string' ||
      !song.mappingEvidence.trim() ||
      song.styles.some((style) => typeof style !== 'string' || !style.trim() || style === '__unknown') ||
      ![null, 'suno'].includes(song.embed)
    )
      throw Error('Invalid catalog song: ' + song.id);
    ids.add(song.id);
    if (song.artwork === null) {
      if (typeof song.artworkGap !== 'string' || !song.artworkGap.trim())
        throw Error('Missing artwork gap evidence: ' + song.id);
    } else if (
      !song.artwork ||
      !(
        song.artwork.sourceUrl === 'https://cdn2.suno.ai/image_large_' + song.id + '.jpeg' ||
        (/^https:\/\/cdn2\.suno\.ai\/image_large_ast_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpeg$/.test(
          song.artwork.sourceUrl,
        ) &&
          song.artwork.sourceSongUrl === songUrl(song.id))
      ) ||
      !/^[a-f0-9]{64}$/.test(song.artwork.sha256) ||
      typeof song.artwork.verifiedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(song.artwork.verifiedAt) ||
      !Number.isFinite(Date.parse(song.artwork.verifiedAt))
    )
      throw Error('Invalid or mismatched Suno artwork: ' + song.id);
    for (const ref of song.references) {
      if (!validReference(ref)) throw Error('Invalid Bible reference: ' + song.id);
    }
    const recording = playback.songs.find((recording) => recording.sunoId === song.id);
    if (
      !recording ||
      recording.title !== song.title ||
      recording.sunoUrl !== songUrl(song.id) ||
      recording.publicUrl !== audioUrl(song.id) ||
      recording.objectName !== 'songs/' + song.id + '/audio.mp3' ||
      recording.storageUri !== 'gs://' + playback.bucket + '/' + recording.objectName ||
      recording.contentType !== 'audio/mpeg' ||
      !Number.isSafeInteger(recording.bytes) ||
      recording.bytes <= 0 ||
      !/^[a-f0-9]{64}$/.test(recording.sha256) ||
      !/^\d+$/.test(recording.storageGeneration) ||
      !Number.isFinite(recording.audio?.durationSeconds) ||
      recording.audio.durationSeconds <= 0 ||
      typeof recording.referenceEvidence !== 'string' ||
      !recording.referenceEvidence.trim() ||
      song.references.map(referenceLabel).join('; ') !== recording.reference
    )
      throw Error('Mismatched playback mapping: ' + song.id);
    const delivered = delivery.songs.find((recording) => recording.sunoId === song.id);
    if (
      !delivered ||
      delivered.title !== song.title ||
      !validHash(delivered.sha256) ||
      !Number.isSafeInteger(delivered.bytes) ||
      delivered.bytes <= 0 ||
      !/^\d+$/.test(delivered.storageGeneration) ||
      delivered.storageGeneration === recording.storageGeneration ||
      delivered.sourceExport?.sha256 !== recording.sha256 ||
      delivered.sourceExport.bytes !== recording.bytes ||
      delivered.sourceExport.storageGeneration !== recording.storageGeneration ||
      delivered.metadata?.title !== song.title ||
      ['artist', 'album', 'albumArtist'].some((key) => delivered.metadata[key] !== 'Word Made Fire') ||
      delivered.metadata.albumArtistCompatibility !== 'TPE2 and TXXX:ALBUMARTIST' ||
      delivered.audio?.byteExactAfterId3 !== true ||
      !validHash(delivered.audio.sha256) ||
      delivered.audio.durationSeconds !== recording.audio.durationSeconds ||
      delivered.audio.sampleRateHz !== recording.audio.sampleRateHz ||
      delivered.audio.channels !== recording.audio.channels ||
      delivered.artwork?.approvedSiteSha256 !== song.artwork?.sha256 ||
      delivered.artwork.approvedSourceUrl !== song.artwork?.sourceUrl ||
      !validHash(delivered.artwork.originalEmbeddedSha256) ||
      !validHash(delivered.artwork.deliveryEmbeddedSha256) ||
      !['preserved', 'approved-replacement'].includes(delivered.artwork.action) ||
      (delivered.artwork.action === 'preserved'
        ? delivered.artwork.deliveryEmbeddedSha256 !== delivered.artwork.originalEmbeddedSha256
        : delivered.artwork.deliveryEmbeddedSha256 !== song.artwork?.sha256) ||
      delivered.verification?.anonymousGetStatus !== 200 ||
      delivered.verification.contentType !== 'audio/mpeg' ||
      !Number.isFinite(Date.parse(delivered.verification.verifiedAt))
    )
      throw Error('Mismatched delivery mapping: ' + song.id);
    if (song.requestId !== undefined) {
      const request = data.requests.find((request) => request.id === song.requestId);
      if (
        !request ||
        typeof song.mappingEvidence !== 'string' ||
        !song.mappingEvidence.trim() ||
        !song.references.some((ref) => sameReference(ref, request.reference)) ||
        data.requests.filter((other) => sameReference(other.reference, request.reference)).length !== 1
      )
        throw Error('Ambiguous or unsupported owner mapping: ' + song.id);
    }
  }
  return data;
};
