'use strict';
const filters = document.querySelector('#song-filters');
const query = document.querySelector('#verse-search');
const style = document.querySelector('#style-filter');
const cards = Array.from(document.querySelectorAll('.song-card')).map(element => ({
    element,
    references: JSON.parse(element.dataset.references),
    styles: JSON.parse(element.dataset.styles)
}));
function filterSongs() {
    let count = 0;
    for (const card of cards) {
        const visible = FireCatalog.matches(card, query.value, style.value);
        card.element.hidden = !visible;
        if (visible) count++;
        else card.element.querySelector('iframe')?.remove();
        const button = card.element.querySelector('[data-embed-url]');
        if (button && !card.element.querySelector('iframe')) {
            button.firstChild.textContent = 'Load player';
            button.setAttribute('aria-expanded', 'false');
        }
    }
    document.querySelector('#song-count').textContent = count + ' of ' + cards.length + ' songs';
    document.querySelector('#no-songs').hidden = count !== 0;
}
filters.hidden = false;
filters.addEventListener('input', filterSongs);
filters.addEventListener('submit', event => {
    event.preventDefault();
    filterSongs();
});
filters.addEventListener('reset', () => {
    query.value = '';
    style.value = '';
    filterSongs();
});
for (const {element} of cards) {
    const button = element.querySelector('[data-embed-url]');
    if (button) button.hidden = false;
    button?.addEventListener('click', () => {
        const existing = element.querySelector('iframe');
        if (existing) {
            existing.remove();
            button.firstChild.textContent = 'Load player';
            button.setAttribute('aria-expanded', 'false');
            return;
        }
        const url = button.dataset.embedUrl;
        if (!FireCatalog.providerUrl(url, 'embed')) throw Error('Unsafe Suno embed URL');
        const frame = document.createElement('iframe');
        frame.src = url;
        frame.title = 'Suno player: ' + element.querySelector('h3').textContent;
        frame.loading = 'lazy';
        frame.referrerPolicy = 'no-referrer';
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups');
        frame.allow = 'encrypted-media';
        element.querySelector('.song-player').append(frame);
        button.firstChild.textContent = 'Unload player';
        button.setAttribute('aria-expanded', 'true');
    });
}
filterSongs();
