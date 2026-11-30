'use strict';
const filters = document.querySelector('#song-filters');
const query = document.querySelector('#verse-search');
const style = document.querySelector('#style-filter');
const book = document.querySelector('#book-filter');
const cards = Array.from(document.querySelectorAll('.song-card')).map(element => ({
    element,
    references: JSON.parse(element.dataset.references),
    styles: JSON.parse(element.dataset.styles),
    timer: null
}));
const detailClosers = new Map();
function closePlayer(card) {
    clearTimeout(card.timer);
    card.timer = null;
    card.element.querySelector('iframe')?.remove();
    const button = card.element.querySelector('[data-embed-url]');
    if (!button) return;
    button.hidden = false;
    button.setAttribute('aria-expanded', 'false');
    card.element.querySelector('.close-player').hidden = true;
    card.element.querySelector('.retry-player').hidden = true;
    card.element.querySelector('.player-status').hidden = true;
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
    const button = element.querySelector('[data-embed-url]');
    if (button) button.hidden = false;
    function openPlayer() {
        if (element.querySelector('iframe')) return;
        const url = button.dataset.embedUrl;
        if (!FireCatalog.providerUrl(url, 'embed')) throw Error('Unsafe Suno embed URL');
        const status = element.querySelector('.player-status');
        const retry = element.querySelector('.retry-player');
        const frame = document.createElement('iframe');
        frame.title = 'Suno player: ' + element.querySelector('h3').textContent;
        frame.referrerPolicy = 'no-referrer';
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups');
        frame.allow = 'encrypted-media';
        status.hidden = false;
        status.textContent = 'Opening Suno player. Audio has not started.';
        const unconfirmed = () => {
            card.timer = null;
            status.textContent = 'If the player is blank or cannot play, open the song title on Suno or retry.';
            retry.hidden = false;
        };
        frame.addEventListener('load', () => {
            clearTimeout(card.timer);
            card.timer = null;
            status.textContent = 'Press Suno\'s play control to listen. Playback and media errors cannot be observed here.';
            retry.hidden = false;
        });
        frame.addEventListener('error', () => {
            clearTimeout(card.timer);
            card.timer = null;
            status.textContent = 'Player could not load. Open the song title on Suno or retry.';
            retry.hidden = false;
        });
        card.timer = setTimeout(unconfirmed, 15000);
        frame.src = url;
        element.querySelector('.song-player').append(frame);
        button.hidden = true;
        button.setAttribute('aria-expanded', 'true');
        const close = element.querySelector('.close-player');
        close.hidden = false;
        close.focus({preventScroll: true});
    }
    button?.addEventListener('click', openPlayer);
    element.querySelector('.close-player')?.addEventListener('click', () => {
        closePlayer(card);
        button.focus({preventScroll: true});
    });
    element.querySelector('.retry-player')?.addEventListener('click', () => {
        closePlayer(card);
        openPlayer();
    });
}
filterSongs();
