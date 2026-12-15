const { esc } = require('../shared/html-escape.js');

function validate(videos, songs) {
  if (!Array.isArray(videos)) throw Error('Expected a video list');
  const seen = new Set();
  for (const video of videos) {
    if (
      !video ||
      !songs.some((song) => song.id === video.songId) ||
      seen.has(video.songId) ||
      !['preview', 'full'].includes(video.kind) ||
      !Number.isFinite(video.durationSeconds) ||
      video.durationSeconds < 1 ||
      !Number.isInteger(video.width) ||
      video.width < 1 ||
      !Number.isInteger(video.height) ||
      video.height < 1 ||
      typeof video.reviewNotes !== 'string' ||
      !video.reviewNotes.trim() ||
      typeof video.credit !== 'string' ||
      !video.credit.trim() ||
      (video.description !== undefined && (typeof video.description !== 'string' || !video.description.trim())) ||
      !Number.isFinite(video.sourceAudioStartSeconds) ||
      video.sourceAudioStartSeconds < 0 ||
      (video.kind === 'full' && video.sourceAudioStartSeconds !== 0)
    )
      throw Error('Invalid video metadata: ' + video?.songId);
    for (const field of ['sourceUrl', 'licenseUrl']) {
      if (video[field] === undefined) continue;
      let url;
      try {
        url = new URL(video[field]);
      } catch {
        throw Error('Invalid video ' + field + ': ' + video.songId);
      }
      if (url.protocol !== 'https:' || url.username || url.password)
        throw Error('Invalid video ' + field + ': ' + video.songId);
    }
    const prefix = 'https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/' + video.songId + '/';
    for (const [field, extension] of [
      ['src', 'mp4'],
      ['poster', '(?:jpg|jpeg|webp)'],
    ]) {
      const value = video[field];
      if (
        typeof value !== 'string' ||
        !value.startsWith(prefix) ||
        !new RegExp('^[a-z0-9][a-z0-9-]*\\.' + extension + '\\?v=[a-f0-9]{64}$').test(value.slice(prefix.length))
      )
        throw Error('Invalid video ' + field + ': ' + video.songId);
    }
    seen.add(video.songId);
  }
  return videos;
}

function labels(video) {
  const seconds = Math.round(video.durationSeconds);
  if (video.kind === 'preview') {
    const text = seconds + 's preview';
    return { text, name: text, description: seconds + '-second preview' };
  }
  const text = 'Full video';
  const description = text + ' - ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return { text, name: description, description };
}

function control(song, video) {
  if (!video) return '';
  const { text, name, description } = labels(video);
  return `<button hidden type="button" class="watch-video" data-video-kind="${video.kind}" data-video-src="${esc(video.src)}" data-video-poster="${esc(video.poster)}" data-video-width="${video.width}" data-video-height="${video.height}" data-video-label="${esc(description)}" data-video-credit="${esc(video.credit || '')}" data-video-description="${esc(video.description || '')}" data-video-source="${esc(video.sourceUrl || '')}" data-video-license="${esc(video.licenseUrl || '')}" data-title="${esc(song.title)}" aria-haspopup="dialog" aria-controls="video-dialog" aria-label="${esc(name + ': Watch ' + song.title)}" title="${esc('Watch ' + description)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m10 9 6 3-6 3z" fill="currentColor"/></svg><span>${esc(text)}</span></button>`;
}

module.exports = { validate, control };
