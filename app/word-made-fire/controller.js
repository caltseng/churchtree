'use strict';
const filters = document.querySelector('#song-filters');
const query = document.querySelector('#verse-search');
const style = document.querySelector('#style-filter');
const book = document.querySelector('#book-filter');
const cards = Array.from(document.querySelectorAll('.song-card')).map((element) => ({
  element,
  references: JSON.parse(element.dataset.references),
  styles: JSON.parse(element.dataset.styles),
}));
const detailClosers = new Map();
const player = document.querySelector('#global-player');
const audio = document.querySelector('#library-audio');
const play = document.querySelector('#player-play');
const previous = document.querySelector('#player-previous');
const next = document.querySelector('#player-next');
const seek = document.querySelector('#player-seek');
const volume = document.querySelector('#player-volume');
const mute = document.querySelector('#player-mute');
const volumeToggle = document.querySelector('#player-volume-toggle');
const more = document.querySelector('#player-more');
const playerSize = document.querySelector('#player-size');
const compactProgress = document.querySelector('#player-compact-progress');
const status = document.querySelector('#player-status');
const retry = document.querySelector('#player-retry');
const tracks = cards.filter((card) => card.element.querySelector('[data-audio-url]'));
const elapsed = document.querySelector('#player-elapsed');
const durationLabel = document.querySelector('#player-duration');
const queueLabel = document.querySelector('#player-queue');
const libraryOrder = tracks.map((_, index) => index);
const videoDialog = document.querySelector('#video-dialog');
const videoStage = document.querySelector('#video-stage');
const videoButtons = Array.from(document.querySelectorAll('.watch-video'));
const videoPrevious = document.querySelector('#video-previous');
const videoNext = document.querySelector('#video-next');
const videoPlay = document.querySelector('#video-play');
const videoSeek = document.querySelector('#video-seek');
const videoMute = document.querySelector('#video-mute');
const videoStatus = document.querySelector('#video-status');
let videoIndex = 0;
let videoOpener;
function videoContext(button) {
  return cards.find((card) => card.element.contains(button));
}
function sizeVideoLayout() {
  if (!videoDialog.open) return;
  const contexts = videoButtons.map(videoContext);
  const styles = contexts.map((context) => context.styles.at(-1) || '');
  const titles = videoButtons.map((button) => button.dataset.title);
  const fields = [
    ['#video-title', titles],
    ['#video-reference', contexts.map((context) => context.references.map(FireCatalog.referenceLabel).join('; '))],
    [
      '#video-description',
      videoButtons.map((button, index) => button.dataset.videoLabel + (styles[index] ? ' / ' + styles[index] : '')),
    ],
    ['.video-adjacent-title', titles],
    ['.video-adjacent-style', styles],
    ['#video-credit', videoButtons.map((button) => button.dataset.videoCredit)],
    ['#video-notes', videoButtons.map((button) => button.dataset.videoDescription)],
    [
      '#video-status',
      [
        'Press play to watch.',
        'Playback blocked. Press play to watch.',
        'Fullscreen unavailable. Continue watching here.',
        'Video ended. Close to continue listening.',
        'Video unavailable. Close to continue listening, or reopen to retry.',
      ],
    ],
  ];
  // Measure the whole catalog at the current text widths, not just the selected song.
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;';
  videoDialog.append(probe);
  for (const [selector, texts] of fields) {
    for (const element of videoDialog.querySelectorAll(selector)) {
      const style = getComputedStyle(element);
      for (const property of ['font', 'letter-spacing', 'text-wrap', 'overflow-wrap', 'word-break'])
        probe.style.setProperty(property, style.getPropertyValue(property));
      const width =
        selector === '#video-notes'
          ? videoDialog.querySelector('.video-footer').getBoundingClientRect().width
          : element.getBoundingClientRect().width;
      probe.style.width = width + 'px';
      let height = 0;
      for (const text of texts) {
        probe.textContent = text;
        height = Math.max(height, probe.getBoundingClientRect().height);
      }
      element.style.minHeight = Math.ceil(height) + 'px';
    }
  }
  probe.remove();
}
window.addEventListener('resize', sizeVideoLayout);
document.fonts.ready.then(sizeVideoLayout);
function updateVideoControls() {
  const video = videoStage.querySelector('video');
  if (!video) return;
  const playing = !video.paused && !video.ended;
  videoDialog.dataset.playing = String(playing);
  setPlayIcon(videoPlay, playing, ' video');
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  videoSeek.max = String(duration);
  videoSeek.value = String(video.currentTime);
  videoSeek.disabled = !duration || !!video.error;
  videoSeek.setAttribute('aria-valuetext', clock(video.currentTime) + ' of ' + clock(duration));
  document.querySelector('#video-time').textContent = clock(video.currentTime) + ' / ' + clock(duration);
  videoMute.setAttribute('aria-pressed', String(video.muted));
  label(videoMute, video.muted ? 'Unmute video' : 'Mute video');
}
function playVideo(video) {
  video.play().catch((error) => {
    if (error.name === 'AbortError') return;
    if (video.isConnected && !video.error) {
      videoStatus.textContent = 'Playback blocked. Press play to watch.';
      updateVideoControls();
    }
  });
}
function toggleVideo() {
  const video = videoStage.querySelector('video');
  if (!video) return;
  if (video.paused || video.ended) playVideo(video);
  else video.pause();
}
videoPlay.addEventListener('click', toggleVideo);
document.querySelector('#video-poster-play').addEventListener('click', toggleVideo);
videoSeek.addEventListener('input', () => {
  const video = videoStage.querySelector('video');
  if (video && Number.isFinite(video.duration)) {
    video.currentTime = Number(videoSeek.value);
    updateVideoControls();
  }
});
videoMute.addEventListener('click', () => {
  const video = videoStage.querySelector('video');
  if (video) video.muted = !video.muted;
});
document.querySelector('#video-fullscreen').addEventListener('click', () => {
  const video = videoStage.querySelector('video');
  if (!video) return;
  if (!video.requestFullscreen && !video.webkitEnterFullscreen) {
    videoStatus.textContent = 'Fullscreen unavailable. Continue watching here.';
    return;
  }
  const request = video.requestFullscreen?.() || video.webkitEnterFullscreen?.();
  request?.catch(() => {
    if (video.isConnected) videoStatus.textContent = 'Fullscreen unavailable. Continue watching here.';
  });
});
document.addEventListener('fullscreenchange', () => {
  const video = videoStage.querySelector('video');
  if (video) video.controls = document.fullscreenElement === video;
});
function pauseVideo() {
  videoStage.querySelector('video')?.pause();
}
function clearVideo() {
  const video = videoStage.querySelector('video');
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    video.remove();
  }
}
document.querySelector('#video-close').addEventListener('click', () => videoDialog.close());
videoDialog.addEventListener('close', () => {
  clearVideo();
  for (const image of videoDialog.querySelectorAll('img')) image.removeAttribute('src');
  videoOpener?.focus({ preventScroll: true });
});
function showVideo(index, autoplay = videoDialog.dataset.playing === 'true') {
  const muted = videoStage.querySelector('video')?.muted || false;
  clearVideo();
  videoIndex = (index + videoButtons.length) % videoButtons.length;
  const button = videoButtons[videoIndex];
  document.querySelector('#video-position').textContent = videoIndex + 1 + ' / ' + videoButtons.length;
  document.querySelector('#video-navigation').hidden = videoButtons.length < 2;
  for (const [control, offset] of [
    [videoPrevious, -1],
    [videoNext, 1],
  ]) {
    const adjacent = videoButtons[(videoIndex + offset + videoButtons.length) % videoButtons.length];
    const action = offset < 0 ? 'Previous video' : 'Next video';
    const styles = videoContext(adjacent).styles.join(' / ');
    control.querySelector('img').src = adjacent.dataset.videoPoster;
    control.querySelector('.video-adjacent-title').textContent = adjacent.dataset.title;
    control.querySelector('.video-adjacent-style').textContent = videoContext(adjacent).styles.at(-1) || '';
    label(control, action + ': ' + adjacent.dataset.title + (styles ? ' - ' + styles : ''));
  }
  resetPlayback(failed);
  updateControls();
  document.querySelector('#video-title').textContent = button.dataset.title;
  const context = videoContext(button);
  const styleLabel = context.styles.at(-1);
  document.querySelector('#video-description').textContent =
    button.dataset.videoLabel + (styleLabel ? ' / ' + styleLabel : '');
  document.querySelector('#video-reference').textContent = context.references
    .map(FireCatalog.referenceLabel)
    .join('; ');
  document.querySelector('#video-ambient-poster').src = button.dataset.videoPoster;
  const credit = document.querySelector('#video-credit');
  credit.textContent = button.dataset.videoCredit;
  credit.hidden = !credit.textContent;
  const info = document.querySelector('#video-info');
  info.hidden = !button.dataset.videoDescription && !button.dataset.videoSource && !button.dataset.videoLicense;
  document.querySelector('#video-notes').textContent = button.dataset.videoDescription;
  for (const [id, url] of [
    ['video-source', button.dataset.videoSource],
    ['video-license', button.dataset.videoLicense],
  ]) {
    const link = document.getElementById(id);
    link.hidden = !url;
    if (url) link.href = url;
    else link.removeAttribute('href');
  }
  videoStatus.textContent = 'Press play to watch.';
  const video = document.createElement('video');
  video.controls = false;
  video.tabIndex = 0;
  video.muted = muted;
  video.playsInline = true;
  const preview = button.dataset.videoKind === 'preview';
  video.preload = 'none';
  video.width = Number(button.dataset.videoWidth);
  video.height = Number(button.dataset.videoHeight);
  video.setAttribute('aria-label', button.dataset.title + ' - ' + button.dataset.videoLabel);
  video.poster = button.dataset.videoPoster;
  video.src = button.dataset.videoSrc;
  video.addEventListener('play', () => {
    if (!video.isConnected) return;
    resetPlayback(failed);
    updateControls();
    videoStatus.textContent = '';
  });
  video.addEventListener('click', () => {
    if (!video.controls) toggleVideo();
  });
  video.addEventListener('keydown', (event) => {
    if (!video.controls && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      toggleVideo();
    }
  });
  for (const event of ['play', 'pause', 'ended', 'loadedmetadata', 'timeupdate', 'volumechange', 'error']) {
    video.addEventListener(event, () => {
      if (video.isConnected) updateVideoControls();
    });
  }
  video.addEventListener('ended', () => {
    if (video.isConnected) videoStatus.textContent = 'Video ended. Close to continue listening.';
  });
  video.addEventListener('error', () => {
    if (video.isConnected && video.error)
      videoStatus.textContent = 'Video unavailable. Close to continue listening, or reopen to retry.';
  });
  videoStage.append(video);
  updateVideoControls();
  if (preview && autoplay) playVideo(video);
}
videoPrevious.addEventListener('click', () => showVideo(videoIndex - 1));
videoNext.addEventListener('click', () => showVideo(videoIndex + 1));
videoDialog.addEventListener('keydown', (event) => {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    ![videoDialog, videoPrevious, videoNext, document.querySelector('#video-close')].includes(event.target)
  )
    return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  showVideo(videoIndex + (event.key === 'ArrowLeft' ? -1 : 1));
});
for (const [index, button] of videoButtons.entries()) {
  button.hidden = false;
  button.addEventListener('click', () => {
    videoOpener = button;
    document.querySelector('#video-info').open = false;
    showVideo(index, true);
    videoDialog.showModal();
    sizeVideoLayout();
  });
}
let current = -1,
  selection = 0,
  failed = false,
  started = false,
  queue = libraryOrder,
  shuffled = false;
const playIcon = '<path d="M7 4v16l14-8z" fill="currentColor"/>';
const pauseIcon = '<path d="M8 4v16M16 4v16" fill="none" stroke="currentColor" stroke-width="4"/>';
function playbackStatus(message, quiet = false) {
  status.textContent = message;
  status.classList.toggle('sr-only', quiet);
}
function label(element, text, name = text) {
  element.setAttribute('aria-label', name);
  element.title = text;
}
function setPlayIcon(button, playing, name = '') {
  const action = playing ? 'Pause' : 'Play';
  label(button, action, action + name);
  button.querySelector('svg').innerHTML = playing ? pauseIcon : playIcon;
}
function clock(seconds) {
  const time = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
}
function updateProgress() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const text = clock(audio.currentTime) + ' of ' + clock(duration);
  compactProgress.max = duration || 1;
  compactProgress.value = audio.currentTime;
  compactProgress.setAttribute('aria-valuetext', text);
  seek.max = String(duration);
  seek.value = String(audio.currentTime);
  seek.disabled = !duration || failed;
  seek.setAttribute('aria-valuetext', text);
  elapsed.textContent = clock(audio.currentTime);
  durationLabel.textContent = clock(duration);
}
function updateControls() {
  const playing = started && !audio.paused && !audio.ended;
  play.disabled = current < 0;
  setPlayIcon(play, playing);
  const position = queue.indexOf(current);
  previous.disabled = position <= 0;
  next.disabled = position < 0 || position === queue.length - 1;
  queueLabel.textContent = current < 0 ? '' : position + 1 + '/' + queue.length;
  const order = shuffled ? 'shuffled' : 'ordered';
  queueLabel.setAttribute(
    'aria-label',
    current < 0 ? 'No song selected' : `Song ${position + 1} of ${queue.length}, ${order} library`,
  );
  tracks.forEach((card, index) => {
    const button = card.element.querySelector('[data-audio-url]');
    const active = index === current;
    card.element.classList.toggle('current-song', active);
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    setPlayIcon(button, active && playing, ': ' + button.dataset.title);
  });
}
function resetPlayback(failure = false) {
  selection++;
  started = false;
  failed = failure;
  retry.hidden = !failure;
  audio.pause();
}
function playbackFailure(message) {
  setPlayerCollapsed(false);
  resetPlayback(true);
  playbackStatus(message);
  updateProgress();
  updateControls();
}
function startPlayback() {
  if (failed) audio.load();
  resetPlayback();
  const token = selection;
  audio.play().catch((error) => {
    // A superseded play() rejects when a different song is selected.
    if (token !== selection) return;
    playbackFailure(error.name === 'NotAllowedError' ? 'Playback blocked. Retry to play.' : 'Audio unavailable.');
  });
}
function selectTrack(index, autoplay = true) {
  if (index < 0 || index >= tracks.length) return;
  const card = tracks[index].element;
  const button = card.querySelector('[data-audio-url]');
  const url = button.dataset.audioUrl;
  if (url !== FireCatalog.audioUrl(button.dataset.songId, button.dataset.audioVersion)) throw Error('Unsafe audio URL');
  resetPlayback();
  current = index;
  document.querySelector('#player-title').textContent = button.dataset.title;
  document.querySelector('#player-reference').textContent = tracks[index].references.length
    ? tracks[index].references.map(FireCatalog.referenceLabel).join('; ')
    : 'Verse reference unconfirmed';
  const artwork = document.querySelector('#player-artwork');
  const cover = card.querySelector('.song-front img');
  artwork.src = cover.dataset.src || cover.src;
  artwork.hidden = false;
  document.querySelector('#player-mp3').href = url;
  document.querySelector('#player-source').href = card.querySelector('h3 a').href;
  more.disabled = false;
  audio.src = url;
  playbackStatus('Paused', true);
  updateProgress();
  updateControls();
  if (autoplay) startPlayback();
}
function togglePlayback() {
  if (current < 0) return;
  if (audio.paused) startPlayback();
  else resetPlayback();
}
function startQueue(shuffle, index) {
  queue = [...libraryOrder];
  if (shuffle) {
    for (let i = queue.length - 1; i > 0; i--) {
      const other = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[other]] = [queue[other], queue[i]];
    }
  }
  shuffled = shuffle;
  selectTrack(index ?? queue[0]);
}
document.querySelector('#library-actions').hidden = false;
document.querySelector('#play-all').addEventListener('click', () => startQueue(false));
document.querySelector('#shuffle').addEventListener('click', () => startQueue(true));
play.addEventListener('click', togglePlayback);
previous.addEventListener('click', () => selectTrack(queue[queue.indexOf(current) - 1]));
next.addEventListener('click', () => selectTrack(queue[queue.indexOf(current) + 1]));
retry.addEventListener('click', () => {
  startPlayback();
  play.focus({ preventScroll: true });
});
seek.addEventListener('input', () => {
  if (Number.isFinite(audio.duration)) audio.currentTime = Number(seek.value);
  updateProgress();
});
function updateVolume() {
  const muted = audio.muted || audio.volume === 0;
  volume.value = String(audio.volume);
  label(mute, muted ? 'Unmute' : 'Mute');
  mute.setAttribute('aria-pressed', String(muted));
  const icon = 'm11 4-6 5H2v6h3l6 5z' + (muted ? 'M16 8l6 8M22 8l-6 8' : 'M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14');
  mute.querySelector('path').setAttribute('d', icon);
  volumeToggle.querySelector('path').setAttribute('d', icon);
  label(volumeToggle, muted ? 'Adjust volume (muted)' : 'Adjust volume');
  volume.setAttribute('aria-valuetext', Math.round(audio.volume * 100) + '%' + (muted ? ', muted' : ''));
}
volume.addEventListener('input', () => {
  audio.volume = Number(volume.value);
  audio.muted = audio.volume === 0;
  updateVolume();
});
mute.addEventListener('click', () => {
  const wasMuted = audio.muted || audio.volume === 0;
  if (wasMuted && audio.volume === 0) audio.volume = 1;
  audio.muted = !wasMuted;
  updateVolume();
});
audio.addEventListener('volumechange', updateVolume);
updateVolume();
const playerPanels = [volumeToggle, more].map((button) => ({
  button,
  panel: document.getElementById(button.getAttribute('aria-controls')),
}));
function setPlayerCollapsed(collapsed) {
  playerPanels.forEach((entry) => closePlayerPanel(entry));
  const active = document.activeElement;
  if (collapsed && active !== play && active !== playerSize && player.contains(active))
    playerSize.focus({ preventScroll: true });
  player.classList.toggle('is-collapsed', collapsed);
  playerSize.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? 'Expand player' : 'Collapse player';
  playerSize.title = label;
  document.querySelector('#player-size-label').textContent = label;
  compactProgress.hidden = !collapsed;
}
playerSize.addEventListener('click', () => setPlayerCollapsed(!player.classList.contains('is-collapsed')));
function closePlayerPanel(entry, restoreFocus = false) {
  entry.panel.hidden = true;
  entry.button.setAttribute('aria-expanded', 'false');
  if (restoreFocus) entry.button.focus({ preventScroll: true });
}
for (const entry of playerPanels) {
  entry.button.addEventListener('click', () => {
    const opening = entry.panel.hidden;
    playerPanels.forEach((other) => closePlayerPanel(other));
    if (!opening) return;
    entry.panel.hidden = false;
    entry.button.setAttribute('aria-expanded', 'true');
    (entry.button === volumeToggle ? volume : entry.panel.querySelector('a')).focus({ preventScroll: true });
  });
  function dismissOnEscape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    closePlayerPanel(entry, true);
  }
  entry.panel.addEventListener('keydown', dismissOnEscape);
  entry.button.addEventListener('keydown', dismissOnEscape);
  entry.panel.addEventListener('focusout', (event) => {
    if (!entry.panel.contains(event.relatedTarget) && !entry.button.contains(event.relatedTarget))
      closePlayerPanel(entry);
  });
}
document.addEventListener('focusin', (event) => {
  playerPanels.forEach((entry) => {
    if (!entry.panel.contains(event.target) && !entry.button.contains(event.target)) closePlayerPanel(entry);
  });
});
for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeking', 'seeked']) {
  audio.addEventListener(event, updateProgress);
}
audio.addEventListener('play', () => {
  pauseVideo();
  playbackStatus('Loading audio...');
  updateControls();
});
audio.addEventListener('playing', () => {
  if (audio.paused || audio.readyState < 3) return;
  started = true;
  playbackStatus('Playing', true);
  updateControls();
});
audio.addEventListener('pause', () => {
  if (!audio.paused) return;
  started = false;
  if (!failed && !audio.ended) playbackStatus('Paused', true);
  updateControls();
});
audio.addEventListener('waiting', () => {
  if (!failed) playbackStatus('Loading audio...');
});
audio.addEventListener('error', () => {
  if (audio.error) playbackFailure('Audio unavailable.');
});
audio.addEventListener('ended', () => {
  // Wrap to the start of the same queue so playback continues until paused.
  selectTrack(queue[(queue.indexOf(current) + 1) % queue.length]);
});
player.hidden = false;
new ResizeObserver(() => {
  document.documentElement.style.setProperty(
    '--player-height',
    Math.ceil(player.getBoundingClientRect().height) + 'px',
  );
}).observe(player);
function filterSongs() {
  let count = 0;
  for (const card of cards) {
    const visible = FireCatalog.matches(card, query.value, style.value, book.querySelector(':checked').value);
    card.element.hidden = !visible;
    if (visible) count++;
  }
  document.querySelector('#song-count').textContent = count + ' of ' + cards.length + ' songs';
  document.querySelector('#no-songs').hidden = count !== 0;
}
filters.hidden = false;
const filterToggle = document.querySelector('#fire-filters-toggle');
const filterPanel = document.querySelector('#fire-filters-panel');
function setFiltersOpen(open) {
  filterPanel.hidden = !open;
  filterToggle.setAttribute('aria-expanded', String(open));
}
filterToggle.hidden = false;
filterToggle.addEventListener('click', () => setFiltersOpen(filterPanel.hidden));
filterPanel.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  setFiltersOpen(false);
  filterToggle.focus();
});
document.addEventListener('pointerdown', (event) => {
  playerPanels.forEach((entry) => {
    if (entry.panel.hidden || entry.panel.contains(event.target) || entry.button.contains(event.target)) return;
    const restoreFocus =
      entry.panel.contains(document.activeElement) &&
      !event.target.closest('a[href], button, input, select, textarea, [tabindex]');
    if (restoreFocus) event.preventDefault();
    closePlayerPanel(entry, restoreFocus);
  });
  if (!event.target.closest('.fire-dock')) setFiltersOpen(false);
  for (const [element, closeDetails] of detailClosers) {
    if (!element.contains(event.target)) closeDetails();
  }
});
document.querySelector('.fire-dock').addEventListener('focusout', (event) => {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFiltersOpen(false);
});
const visibleCards = new Set();
function updateWaves() {
  cards.forEach(({ element }) => {
    element.dataset.waveVisible = String(visibleCards.has(element) && !document.hidden);
  });
}
const waveObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      visibleCards.add(entry.target);
      // Covers load only once their card is on screen to keep the first view light.
      const cover = entry.target.querySelector('img[data-src]');
      if (cover) cover.src = cover.dataset.src;
    } else visibleCards.delete(entry.target);
  });
  updateWaves();
});
cards.forEach(({ element }) => waveObserver.observe(element));
document.addEventListener('visibilitychange', updateWaves);
filters.addEventListener('input', filterSongs);
filters.addEventListener('submit', (event) => {
  event.preventDefault();
  filterSongs();
});
filters.addEventListener('reset', () => {
  query.value = '';
  style.value = '';
  book.querySelector('[value=""]').checked = true;
  filterSongs();
});
for (const card of cards) {
  const { element } = card;
  const details = element.querySelector('.song-details');
  const summary = details.querySelector('summary');
  const front = element.querySelector('.song-front');
  let pinned = false,
    hovered = false,
    focused = false,
    suppressed = false;
  function reveal() {
    details.open = !suppressed && (pinned || hovered || focused);
    front.inert = details.open;
    front.setAttribute('aria-hidden', String(details.open));
  }
  function closeDetails() {
    pinned = false;
    hovered = false;
    suppressed = true;
    reveal();
  }
  summary.addEventListener('click', (event) => {
    event.preventDefault();
    if (pinned) closeDetails();
    else {
      pinned = true;
      suppressed = false;
      reveal();
    }
  });
  element.querySelector('.song-back').addEventListener('click', () => summary.click());
  const cover = element.querySelector('.song-cover');
  function hoverArtwork(event) {
    if (event.pointerType === 'touch' || !matchMedia('(hover: hover)').matches) return;
    const bounds = cover.getBoundingClientRect();
    const inside = event.clientY >= bounds.top && event.clientY < bounds.bottom;
    if (inside === hovered) return;
    hovered = inside;
    if (inside) suppressed = false;
    reveal();
  }
  element.addEventListener('pointerenter', hoverArtwork);
  element.addEventListener('pointermove', hoverArtwork);
  element.addEventListener('pointerleave', () => {
    hovered = false;
    reveal();
  });
  details.addEventListener('focusin', (event) => {
    if (event.target === summary && !summary.matches(':focus-visible')) return;
    focused = true;
    suppressed = false;
    reveal();
  });
  details.addEventListener('focusout', (event) => {
    focused = details.contains(event.relatedTarget);
    reveal();
  });
  detailClosers.set(element, closeDetails);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && details.open) {
      if (details.contains(document.activeElement)) summary.focus({ preventScroll: true });
      closeDetails();
      event.preventDefault();
    }
  });
  const button = element.querySelector('[data-audio-url]');
  if (button) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const index = tracks.indexOf(card);
      if (index === current) togglePlayback();
      else startQueue(false, index);
    });
  }
}
if (tracks.length) selectTrack(Math.floor(Math.random() * tracks.length), false);
filterSongs();
