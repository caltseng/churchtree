const {esc} = require('../html-escape.js');
const catalog = require('../word-made-fire/catalog.js');
module.exports = function buildFire(input) {
const data = catalog.validate(input);
const styles = [...new Set(data.songs.flatMap(song => song.styles))].sort();
return {
    options: styles.map(style => `<option value="${esc(style)}">${esc(style)}</option>`).join(''),
    count: data.songs.length,
    verifiedOn: data.verifiedOn,
    playlistUrl: data.playlistUrl,
    cards: data.songs.map(song => {
        const url = catalog.songUrl(song.id), embed = catalog.embedUrl(song);
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}">
<h3>${esc(song.title)}</h3>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'}</p>
<p class="fire-note">${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}</p>
<a class="song-link" href="${esc(url)}">Listen on Suno<span class="sr-only">: ${esc(song.title)}</span> <span aria-hidden="true">&nearr;</span></a>
${embed ? `<button hidden type="button" data-embed-url="${esc(embed)}" aria-expanded="false" aria-controls="player-${song.id}">Load player<span class="sr-only">: ${esc(song.title)}</span></button><div class="song-player" id="player-${song.id}"></div>` : ''}
</li>`;
    }).join('\n')
};
};
