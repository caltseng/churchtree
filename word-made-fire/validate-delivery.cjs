'use strict';
const validHash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
module.exports = function validateDelivery(data) {
  const { playback, delivery } = data;
  if (
    !delivery ||
    delivery.schemaVersion !== 1 ||
    delivery.sourceExportReceipt?.file !== 'word-made-fire/source-export-20261201.receipt' ||
    delivery.sourceExportReceipt.file !== playback.sourceReceipt?.file ||
    delivery.sourceExportReceipt.sha256 !== playback.sourceReceipt.sha256 ||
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
  for (const song of data.songs) {
    const recording = playback.songs.find((recording) => recording.sunoId === song.id);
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
  }
  const current = new Set(data.songs.map((song) => song.id));
  for (const removal of delivery.removals || []) {
    if (
      !Array.isArray(removal.sunoIds) ||
      !removal.sunoIds.length ||
      removal.sunoIds.some((id) => current.has(id)) ||
      !Array.isArray(removal.retainedObjects) ||
      !removal.retainedObjects.every((object) => /^\d+$/.test(object.generation))
    )
      throw Error('Invalid delivery removal: ' + removal.revision);
  }
  return data;
};
