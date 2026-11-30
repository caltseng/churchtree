const {esc} = require('../html-escape.js');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const catalog = require('../word-made-fire/catalog.js');
const bookAbbreviations = {
    Genesis: 'Gen', Exodus: 'Exod', Leviticus: 'Lev', Numbers: 'Num', Deuteronomy: 'Deut',
    Joshua: 'Josh', Judges: 'Judg', Ruth: 'Ruth', '1 Samuel': '1 Sam', '2 Samuel': '2 Sam',
    '1 Kings': '1 Kgs', '2 Kings': '2 Kgs', '1 Chronicles': '1 Chr', '2 Chronicles': '2 Chr',
    Ezra: 'Ezra', Nehemiah: 'Neh', Esther: 'Esth', Job: 'Job', Psalms: 'Ps', Proverbs: 'Prov',
    Ecclesiastes: 'Eccl', 'Song of Solomon': 'Song', Isaiah: 'Isa', Jeremiah: 'Jer',
    Lamentations: 'Lam', Ezekiel: 'Ezek', Daniel: 'Dan', Hosea: 'Hos', Joel: 'Joel', Amos: 'Amos',
    Obadiah: 'Obad', Jonah: 'Jonah', Micah: 'Mic', Nahum: 'Nah', Habakkuk: 'Hab',
    Zephaniah: 'Zeph', Haggai: 'Hag', Zechariah: 'Zech', Malachi: 'Mal',
    Matthew: 'Matt', Mark: 'Mark', Luke: 'Luke', John: 'John', Acts: 'Acts', Romans: 'Rom',
    '1 Corinthians': '1 Cor', '2 Corinthians': '2 Cor', Galatians: 'Gal', Ephesians: 'Eph',
    Philippians: 'Phil', Colossians: 'Col', '1 Thessalonians': '1 Thess', '2 Thessalonians': '2 Thess',
    '1 Timothy': '1 Tim', '2 Timothy': '2 Tim', Titus: 'Titus', Philemon: 'Phlm', Hebrews: 'Heb',
    James: 'Jas', '1 Peter': '1 Pet', '2 Peter': '2 Pet', '1 John': '1 John', '2 John': '2 John',
    '3 John': '3 John', Jude: 'Jude', Revelation: 'Rev'
};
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
        `<div class="book-group" role="group" aria-label="${esc(group.label)}"><p class="fire-note">${esc(group.label)}</p><div class="book-grid">${group.books.map(({book, count}) =>
            bookTile(book, bookAbbreviations[book], count)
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
        let artwork = '<img src="../assets/brand/word-made-fire.png" width="36" height="36" alt="Word Made Fire">';
        if (song.artwork) {
            const file = catalog.artworkPath(song);
            const hash = createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', file))).digest('hex');
            if (hash !== song.artwork.sha256) throw Error('Suno artwork bytes do not match provenance: ' + song.id);
            artwork = `<img class="song-artwork" src="../${file}?v=${hash}" alt="${esc(song.title)} artwork from Suno" decoding="async">`;
        }
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}">
<h3><a href="${esc(url)}">${esc(song.title)}<span class="sr-only"> on Suno</span></a></h3>
<div class="song-cover">${waves}<div class="song-front">
${artwork}
<div>
${song.artwork ? '' : '<p class="fire-note">Suno artwork unavailable.</p>'}
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'}</p>
<p class="fire-note">${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}</p>
</div></div></div><details class="song-details"><summary>Details<span class="sr-only">: ${esc(song.title)}</span></summary>
<div class="song-back" tabindex="0" aria-label="Metadata: ${esc(song.title)}">
<p class="liner-label">Liner notes</p>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'} &middot; ${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}.</p>
${request ? '<p class="fire-note">' + esc(request.inspiration) + '. ' + esc(request.descriptors) + '.</p>' : ''}
</div></details>
<div class="song-controls">${embed ? `<button hidden type="button" class="open-player" data-embed-url="${esc(embed)}" aria-expanded="false" aria-controls="player-${song.id}" aria-describedby="playback-gap"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4v16l14-8z" fill="currentColor"/></svg><span class="sr-only">Play: ${esc(song.title)}</span></button>` : ''}
${embed ? `<button hidden type="button" class="close-player" title="Close player"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="sr-only">Close player: ${esc(song.title)}</span></button>` : ''}</div>
${embed ? `<div class="song-player" id="player-${song.id}"></div><p class="player-status fire-note" role="status" hidden></p><button hidden type="button" class="retry-player" title="Retry player"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 7v5h-5M20 12a8 8 0 1 0-2 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sr-only">Retry player: ${esc(song.title)}</span></button>` : ''}
</li>`;
    }).join('\n')
};
};
