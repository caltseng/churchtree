const {esc} = require('../html-escape.js');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const catalog = require('../word-made-fire/catalog.js');
const imageManifest = require('../assets/word-made-fire/optimized/manifest.json');
const shell = require('./page-shell.cjs');
function bookTile(book, abbreviation, count) {
    if (!abbreviation) throw Error('Missing book abbreviation: ' + book);
    const countLabel = count ? count + (count === 1 ? ' song' : ' songs') : 'no songs';
    const id = 'book-count-' + (book ? book.toLowerCase().replaceAll(' ', '-') : 'all');
    return `<label class="book-tile" title="${esc(book || 'All books')} (${countLabel})">
<input class="sr-only" type="radio" name="book" value="${esc(book)}" aria-label="${esc(book || 'All books')}" aria-describedby="${id}"${book && count === 0 ? ' disabled' : ''}${book ? '' : ' checked'}>
<span class="book-tile-face"><span>${esc(abbreviation)}</span><span id="${id}" class="book-count"><span aria-hidden="true">${count}</span><span class="sr-only">${countLabel}</span></span></span></label>`;
}
module.exports = function buildFire(input) {
const data = catalog.validate(input);
const styles = [...new Set(data.songs.flatMap(song => song.styles))].sort();
const waves = '<div class="song-waves" aria-hidden="true">' + Array.from({length: 12}, (_, index) =>
    `<i style="--wave-height:${35 + Math.round(Math.abs(Math.sin(index * .65)) * 60)}%;--wave-delay:${-index * .18}s"></i>`
).join('') + '</div>';
return {
    bookTiles: bookTile('', 'All', data.songs.length) + catalog.bookCounts(data.songs).map(group =>
        `<div class="book-group" role="group" aria-label="${esc(group.label)}"><p class="fire-note">${esc(group.label)}</p><div class="book-grid">${group.books.map(({book, abbreviation, count}) =>
            bookTile(book, abbreviation, count)
        ).join('')}</div></div>`
    ).join(''),
    options: styles.map(style => `<option value="${esc(style)}">${esc(style)}</option>`).join(''),
    count: data.songs.length,
    verifiedOn: data.verifiedOn,
    verifiedAt: data.verifiedAt,
    playlistUrl: data.playlistUrl,
    requests: '',
    cards: data.songs.map(song => {
        const url = catalog.songUrl(song.id), embed = catalog.embedUrl(song);
        const request = data.requests.find(request => request.id === song.requestId);
        let artwork = '<img src="../assets/word-made-fire/optimized/poster.png" width="36" height="36" alt="Word Made Fire">';
        if (song.artwork) {
            const file = catalog.artworkPath(song);
            const hash = createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', file))).digest('hex');
            if (hash !== song.artwork.sha256) throw Error('Suno artwork bytes do not match provenance: ' + song.id);
            const derivative = imageManifest.covers[song.id];
            if (!derivative || derivative.sourceSha256 !== hash ||
                createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', derivative.file))).digest('hex') !== derivative.sha256) {
                throw Error('Suno thumbnail does not match its source: ' + song.id);
            }
            artwork = `<img class="song-artwork" src="../${derivative.file}" width="256" height="256" alt="${esc(song.title)} artwork from Suno" decoding="async">`;
        }
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}">
<div class="song-cover">${waves}<div class="song-front">
${artwork}
${song.artwork ? '' : '<p class="fire-note">Suno artwork unavailable.</p>'}
</div>
<details class="song-details"><summary><span class="sr-only">Details: ${esc(song.title)}</span></summary>
<div class="song-back" tabindex="0" aria-label="Metadata: ${esc(song.title)}">
<p class="liner-label">Liner notes</p>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'} &middot; ${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}.</p>
${request ? '<p class="fire-note">' + esc(request.inspiration) + '. ' + esc(request.descriptors) + '.</p>' : ''}
</div></details>
</div>
<div class="song-caption">
<h3><a href="${esc(url)}">${esc(song.title)}<span class="song-source" aria-hidden="true"> &nearr;</span><span class="sr-only"> on Suno</span></a></h3>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'}</p>
<div class="song-caption-footer">
<p class="song-genre fire-note">${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}</p>
<div class="song-controls">${embed ? `<button hidden type="button" class="open-player" data-embed-url="${esc(embed)}" aria-expanded="false" aria-controls="player-${song.id}" aria-describedby="playback-gap"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4v16l14-8z" fill="currentColor"/></svg><span class="sr-only">Play: ${esc(song.title)}</span></button>` : ''}
${embed ? `<button hidden type="button" class="close-player" title="Close player"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="sr-only">Close player: ${esc(song.title)}</span></button>` : ''}</div>
</div>
${embed ? `<div class="song-player" id="player-${song.id}"></div><p class="player-status fire-note" role="status" hidden></p><button hidden type="button" class="retry-player" title="Retry player"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 7v5h-5M20 12a8 8 0 1 0-2 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sr-only">Retry player: ${esc(song.title)}</span></button>` : ''}
</div>
</li>`;
    }).join('\n')
};
};

if (require.main === module) {
    const root = path.resolve(__dirname, '..');
    const values = module.exports(require('../word-made-fire/data.cjs'));
    const html = fs.readFileSync(path.join(root, 'templates/word-made-fire.html'), 'utf8')
        .replace(/\{\{fire-(\w+)\}\}/g, (_, key) => {
            if (!Object.hasOwn(values, key)) throw new Error('Unknown Fire template field: ' + key);
            return values[key];
        })
        .replace('{{head}}', () => shell.head({
            title: 'Word Made Fire', description: 'Short Bible verses set to music. Listen to the Word Made Fire playlist.',
            canonical: `https://${shell.domain}/word-made-fire/`, siteName: 'Word Made Fire',
            icon: 'assets/word-made-fire/optimized/poster.png', themeScript: false, brandStyles: false
        }))
        .replace('{{skip}}', () => shell.skipLink('main', 'Skip to Word Made Fire'));
    fs.mkdirSync(path.join(root, 'word-made-fire'), {recursive: true});
    fs.writeFileSync(path.join(root, 'word-made-fire/index.html'), html);
    console.log('Built Word Made Fire: ' + values.count + ' songs.');
}
