'use strict';
const filters = document.querySelector('#song-filters');
const query = document.querySelector('#verse-search');
const style = document.querySelector('#style-filter');
const book = document.querySelector('#book-filter');
const cards = Array.from(document.querySelectorAll('.song-card')).map(element => ({
    element,
    references: JSON.parse(element.dataset.references),
    styles: JSON.parse(element.dataset.styles)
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
const tracks = cards.filter(card => card.element.querySelector('[data-audio-url]'));
let current = -1, selection = 0, failed = false, started = false;
let queue = tracks.map((_, index) => index), queueMode = 'Library order';
const playIcon = '<path d="M7 4v16l14-8z" fill="currentColor"/>';
const pauseIcon = '<path d="M8 4v16M16 4v16" fill="none" stroke="currentColor" stroke-width="4"/>';
function playbackStatus(message, quiet = false) {
    status.textContent = message;
    status.classList.toggle('sr-only', quiet);
}
function clock(seconds) {
    const time = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
}
function updateProgress() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    compactProgress.max = duration || 1;
    compactProgress.value = audio.currentTime;
    compactProgress.setAttribute('aria-valuetext', clock(audio.currentTime) + ' of ' + clock(duration));
    seek.max = String(duration);
    seek.value = String(audio.currentTime);
    seek.disabled = !duration || failed;
    seek.setAttribute('aria-valuetext', clock(audio.currentTime) + ' of ' + clock(duration));
    document.querySelector('#player-elapsed').textContent = clock(audio.currentTime);
    document.querySelector('#player-duration').textContent = clock(duration);
}
function updateControls() {
    const playing = started && !audio.paused && !audio.ended;
    play.disabled = current < 0;
    play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    play.title = playing ? 'Pause' : 'Play';
    play.querySelector('svg').innerHTML = playing ? pauseIcon : playIcon;
    const position = queue.indexOf(current);
    previous.disabled = position <= 0;
    next.disabled = position < 0 || position === queue.length - 1;
    const queueLabel = document.querySelector('#player-queue');
    queueLabel.textContent = current < 0 ? '' : (position + 1) + '/' + queue.length;
    queueLabel.setAttribute('aria-label', current < 0 ? 'No song selected'
        : 'Song ' + (position + 1) + ' of ' + queue.length + ', ' + (queueMode === 'Library order' ? 'ordered library' : 'shuffled library'));
    tracks.forEach((card, index) => {
        const button = card.element.querySelector('[data-audio-url]');
        const active = index === current;
        card.element.classList.toggle('current-song', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
        const action = active && playing ? 'Pause' : 'Play';
        button.setAttribute('aria-label', action + ': ' + button.dataset.title);
        button.title = action;
        button.querySelector('svg').innerHTML = active && playing ? pauseIcon : playIcon;
    });
}
function playbackFailure(message) {
    setPlayerCollapsed(false);
    failed = true;
    started = false;
    audio.pause();
    playbackStatus(message);
    retry.hidden = false;
    updateProgress();
    updateControls();
}
function startPlayback() {
    const token = ++selection;
    failed = false;
    started = false;
    retry.hidden = true;
    playbackStatus('Loading audio...');
    updateControls();
    audio.play().then(() => {
        if (token !== selection || audio.paused) return;
        started = true;
        playbackStatus('Playing', true);
        updateControls();
    }).catch(error => {
        // A superseded play() rejects when a different song is selected.
        if (token !== selection) return;
        playbackFailure(error.name === 'NotAllowedError'
            ? 'Playback blocked. Retry to play.'
            : 'Audio unavailable.');
    });
}
function selectTrack(index, autoplay = true) {
    if (index < 0 || index >= tracks.length) return;
    const card = tracks[index].element;
    const button = card.querySelector('[data-audio-url]');
    const url = button.dataset.audioUrl;
    if (url !== FireCatalog.audioUrl(button.dataset.songId, button.dataset.audioVersion)) throw Error('Unsafe audio URL');
    selection++;
    audio.pause();
    current = index;
    started = false;
    failed = false;
    retry.hidden = true;
    document.querySelector('#player-title').textContent = button.dataset.title;
    document.querySelector('#player-reference').textContent = tracks[index].references.length
        ? tracks[index].references.map(FireCatalog.referenceLabel).join('; ') : 'Verse reference unconfirmed';
    const artwork = document.querySelector('#player-artwork');
    artwork.src = card.querySelector('.song-front img').src;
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
function initializeSelection() {
    if (current < 0 && tracks.length) selectTrack(Math.floor(Math.random() * tracks.length), false);
}
function togglePlayback() {
    if (current < 0) return;
    if (audio.paused) {
        if (failed) audio.load();
        startPlayback();
    } else {
        selection++;
        audio.pause();
        started = false;
        if (!failed) playbackStatus('Paused', true);
        updateControls();
    }
}
function startQueue(shuffle) {
    queue = tracks.map((_, index) => index);
    if (shuffle) {
        for (let index = queue.length - 1; index > 0; index--) {
            const other = Math.floor(Math.random() * (index + 1));
            [queue[index], queue[other]] = [queue[other], queue[index]];
        }
    }
    queueMode = shuffle ? 'Shuffled library' : 'Library order';
    selectTrack(queue[0]);
}
const libraryActions = document.querySelector('#library-actions');
libraryActions.hidden = false;
document.querySelector('#play-all').addEventListener('click', () => startQueue(false));
document.querySelector('#shuffle').addEventListener('click', () => startQueue(true));
play.addEventListener('click', togglePlayback);
previous.addEventListener('click', () => selectTrack(queue[queue.indexOf(current) - 1]));
next.addEventListener('click', () => selectTrack(queue[queue.indexOf(current) + 1]));
retry.addEventListener('click', () => {
    selection++;
    audio.load();
    startPlayback();
    play.focus({preventScroll: true});
});
seek.addEventListener('input', () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = Number(seek.value);
    updateProgress();
});
function updateVolume() {
    const muted = audio.muted || audio.volume === 0;
    volume.value = String(audio.volume);
    mute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    mute.title = muted ? 'Unmute' : 'Mute';
    mute.setAttribute('aria-pressed', String(muted));
    const icon = 'm11 4-6 5H2v6h3l6 5z' + (muted
        ? 'M16 8l6 8M22 8l-6 8'
        : 'M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14');
    mute.querySelector('path').setAttribute('d', icon);
    volumeToggle.querySelector('path').setAttribute('d', icon);
    volumeToggle.setAttribute('aria-label', muted ? 'Adjust volume (muted)' : 'Adjust volume');
    volumeToggle.title = muted ? 'Adjust volume (muted)' : 'Adjust volume';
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
const playerPanels = [volumeToggle, more].map(button => ({
    button, panel: document.getElementById(button.getAttribute('aria-controls'))
}));
function setPlayerCollapsed(collapsed) {
    playerPanels.forEach(entry => closePlayerPanel(entry));
    const active = document.activeElement;
    if (collapsed && active !== play && active !== playerSize && player.contains(active)) playerSize.focus({preventScroll: true});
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
    if (restoreFocus) entry.button.focus({preventScroll: true});
}
for (const entry of playerPanels) {
    entry.button.addEventListener('click', () => {
        const opening = entry.panel.hidden;
        playerPanels.forEach(other => closePlayerPanel(other));
        if (!opening) return;
        entry.panel.hidden = false;
        entry.button.setAttribute('aria-expanded', 'true');
        (entry.button === volumeToggle ? volume : entry.panel.querySelector('a')).focus({preventScroll: true});
    });
    function dismissOnEscape(event) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        closePlayerPanel(entry, true);
    }
    entry.panel.addEventListener('keydown', dismissOnEscape);
    entry.button.addEventListener('keydown', dismissOnEscape);
    entry.panel.addEventListener('focusout', event => {
        if (!entry.panel.contains(event.relatedTarget) && !entry.button.contains(event.relatedTarget)) closePlayerPanel(entry);
    });
}
document.addEventListener('pointerdown', event => {
    playerPanels.forEach(entry => {
        if (entry.panel.hidden || entry.panel.contains(event.target) || entry.button.contains(event.target)) return;
        const restoreFocus = entry.panel.contains(document.activeElement) &&
            !event.target.closest('a[href], button, input, select, textarea, [tabindex]');
        if (restoreFocus) event.preventDefault();
        closePlayerPanel(entry, restoreFocus);
    });
});
document.addEventListener('focusin', event => {
    playerPanels.forEach(entry => {
        if (!entry.panel.contains(event.target) && !entry.button.contains(event.target)) closePlayerPanel(entry);
    });
});
for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeking', 'seeked']) {
    audio.addEventListener(event, updateProgress);
}
audio.addEventListener('play', () => {
    playbackStatus('Loading audio...');
    updateControls();
});
audio.addEventListener('playing', () => {
    if (audio.paused || audio.readyState < 3) return;
    started = true;
    failed = false;
    retry.hidden = true;
    playbackStatus('Playing', true);
    updateControls();
});
audio.addEventListener('pause', () => {
    if (!audio.paused) return;
    started = false;
    if (!failed && !audio.ended) playbackStatus('Paused', true);
    updateControls();
});
audio.addEventListener('waiting', () => { if (!failed) playbackStatus('Loading audio...'); });
audio.addEventListener('error', () => {
    if (audio.error) playbackFailure('Audio unavailable.');
});
audio.addEventListener('ended', () => {
    const position = queue.indexOf(current);
    if (position < queue.length - 1) selectTrack(queue[position + 1]);
    else {
        playbackStatus('End of library.');
        updateControls();
    }
});
player.hidden = false;
new ResizeObserver(() => {
    document.documentElement.style.setProperty('--player-height', Math.ceil(player.getBoundingClientRect().height) + 'px');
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
filterPanel.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    setFiltersOpen(false);
    filterToggle.focus();
});
document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.fire-dock')) setFiltersOpen(false);
    for (const [element, closeDetails] of detailClosers) {
        if (!element.contains(event.target)) closeDetails();
    }
});
document.querySelector('.fire-dock').addEventListener('focusout', event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFiltersOpen(false);
});
const visibleCards = new Set();
function updateWaves() {
    cards.forEach(({element}) => {
        element.dataset.waveVisible = String(visibleCards.has(element) && !document.hidden);
    });
}
const waveObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (entry.isIntersecting) visibleCards.add(entry.target);
        else visibleCards.delete(entry.target);
    });
    updateWaves();
});
cards.forEach(({element}) => waveObserver.observe(element));
document.addEventListener('visibilitychange', updateWaves);
filters.addEventListener('input', filterSongs);
filters.addEventListener('submit', event => {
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
    const {element} = card;
    const details = element.querySelector('.song-details');
    const summary = details.querySelector('summary');
    const front = element.querySelector('.song-front');
    let pinned = false, hovered = false, focused = false, suppressed = false;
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
    summary.addEventListener('click', event => {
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
    element.addEventListener('pointerleave', () => { hovered = false; reveal(); });
    details.addEventListener('focusin', event => {
        if (event.target === summary && !summary.matches(':focus-visible')) return;
        focused = true;
        suppressed = false;
        reveal();
    });
    details.addEventListener('focusout', event => {
        focused = details.contains(event.relatedTarget);
        reveal();
    });
    detailClosers.set(element, closeDetails);
    element.addEventListener('keydown', event => {
        if (event.key === 'Escape' && details.open) {
            if (details.contains(document.activeElement)) summary.focus({preventScroll: true});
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
            else {
                queue = tracks.map((_, trackIndex) => trackIndex);
                queueMode = 'Library order';
                selectTrack(index);
            }
        });
    }
}
initializeSelection();
filterSongs();
