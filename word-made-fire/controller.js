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
function closePlayer(card) {
    const audio = card.element.querySelector('audio');
    if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        audio.remove();
    }
    const player = card.element.querySelector('.song-player');
    player.hidden = true;
    player.querySelector('.player-status').textContent = '';
    const button = card.element.querySelector('[data-audio-url]');
    if (!button) return;
    button.hidden = false;
    button.setAttribute('aria-expanded', 'false');
    card.element.querySelector('.close-player').hidden = true;
}
function filterSongs() {
    let count = 0;
    for (const card of cards) {
        const visible = FireCatalog.matches(card, query.value, style.value, book.querySelector(':checked').value);
        card.element.hidden = !visible;
        if (visible) count++;
        else closePlayer(card);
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
    if (button) button.hidden = false;
    function openPlayer() {
        if (element.querySelector('audio')) return;
        const url = button.dataset.audioUrl;
        if (url !== FireCatalog.audioUrl(button.dataset.songId)) throw Error('Unsafe audio URL');
        cards.filter(other => other !== card).forEach(closePlayer);
        const player = element.querySelector('.song-player');
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'none';
        audio.setAttribute('aria-label', 'Audio: ' + element.querySelector('h3 a').textContent.trim());
        audio.addEventListener('error', () => {
            if (!audio.isConnected) return;
            player.querySelector('.player-status').textContent = 'Audio unavailable. Open the MP3 or listen on Suno.';
        });
        audio.addEventListener('play', () => {
            if (!audio.isConnected) return;
            cards.filter(other => other !== card).forEach(closePlayer);
        });
        audio.src = url;
        player.prepend(audio);
        player.hidden = false;
        button.hidden = true;
        button.setAttribute('aria-expanded', 'true');
        const close = element.querySelector('.close-player');
        close.hidden = false;
        audio.focus({preventScroll: true});
    }
    button?.addEventListener('click', openPlayer);
    element.querySelector('.close-player')?.addEventListener('click', () => {
        closePlayer(card);
        button.focus({preventScroll: true});
    });
}
filterSongs();
