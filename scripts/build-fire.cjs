const {esc} = require('../html-escape.js');
const catalog = require('../word-made-fire/catalog.js');
module.exports = function buildFire(input) {
const data = catalog.validate(input);
const styles = [...new Set(data.songs.flatMap(song => song.styles))].sort();
return {
    bookOptions: catalog.bookCounts(data.songs).map(group =>
        `<optgroup label="${esc(group.label)}">${group.books.map(({book, count}) =>
            `<option value="${esc(book)}">${esc(book)} (${count ? count + (count === 1 ? ' song' : ' songs') : 'no songs'})</option>`
        ).join('')}</optgroup>`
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
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}">
<h3><a href="${esc(url)}">${esc(song.title)}<span class="sr-only"> on Suno</span></a></h3>
<div class="song-cover"><div class="song-vinyl" aria-hidden="true"></div><div class="song-front">
<img src="../assets/brand/word-made-fire.png" width="36" height="36" alt="">
<div>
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
