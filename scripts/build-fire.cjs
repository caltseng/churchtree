const {esc} = require('../html-escape.js');
const catalog = require('../word-made-fire/catalog.js');
module.exports = function buildFire(input) {
const data = catalog.validate(input);
const styles = [...new Set(data.songs.flatMap(song => song.styles))].sort();
return {
    options: styles.map(style => `<option value="${esc(style)}">${esc(style)}</option>`).join(''),
    count: data.songs.length,
    verifiedOn: data.verifiedOn,
    verifiedAt: data.verifiedAt,
    playlistUrl: data.playlistUrl,
    requests: `<details class="owner-requests"><summary>Owner requests (${data.requests.length}) and production brief</summary>
<p class="fire-note">${esc(data.requestSource)}</p>
<ul>${data.productionBrief.map(text => `<li>${esc(text)}</li>`).join('')}</ul>
<ol>${data.requests.map(request => {
    const mapped = data.songs.filter(song => song.requestId === request.id);
    return `<li><details><summary>${esc(catalog.referenceLabel(request.reference))} &middot; ${esc(request.translation)} &middot; ${esc(request.suggestedTitle)} (suggested)</summary>
<p>${esc(request.inspiration)}. ${esc(request.descriptors)}.</p>
<p class="fire-note">${mapped.length ? 'Owner-request correspondence: ' + mapped.map(song => esc(song.title)).join('; ') + '. Recording text and translation unverified.' : 'Unmatched request; no published song mapping confirmed.'}</p></details></li>`;
}).join('')}</ol></details>`,
    cards: data.songs.map(song => {
        const url = catalog.songUrl(song.id), embed = catalog.embedUrl(song);
        const request = data.requests.find(request => request.id === song.requestId);
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}">
<h3>${esc(song.title)}</h3>
<div class="song-faces"><div class="song-cover"><div class="song-vinyl" aria-hidden="true"></div><div class="song-front">
<img src="../assets/brand/word-made-fire.png" width="36" height="36" alt="">
<div>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'}</p>
<p class="fire-note">${request ? 'Owner-requested ' + esc(request.translation) + ' &middot; ' : ''}${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}</p>
</div></div></div><details class="song-details"><summary>Details<span class="sr-only">: ${esc(song.title)}</span></summary>
<div class="song-back" tabindex="0" aria-label="Metadata: ${esc(song.title)}">
<p class="liner-label">Liner notes</p>
<p>${song.references.length ? song.references.map(ref => esc(catalog.referenceLabel(ref))).join('; ') : 'Verse reference unconfirmed'} &middot; ${song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed'}.</p>
${request ? '<p>Reference and ' + esc(request.translation) + ' translation are owner-requested; recording text and translation unverified.</p>' : ''}
<p>${request ? 'Owner request: ' + esc(request.inspiration) + '. ' + esc(request.descriptors) + '.' : 'No owner request mapping confirmed.'}</p>
<p class="fire-note">${request ? esc(song.mappingEvidence) : 'Recording translation unconfirmed. References are title-derived; styles are public playlist labels.'}</p>
</div></details></div>
<div class="song-controls">${embed ? `<button hidden type="button" data-embed-url="${esc(embed)}" aria-expanded="false" aria-controls="player-${song.id}" aria-describedby="playback-gap">Play<span class="sr-only">: ${esc(song.title)}</span></button>` : ''}
<a class="song-link" href="${esc(url)}">Source<span class="sr-only">: ${esc(song.title)} on Suno</span> <span aria-hidden="true">&nearr;</span></a>
${embed ? '<button hidden type="button" class="close-player">Close player<span class="sr-only">: ' + esc(song.title) + '</span></button>' : ''}</div>
${embed ? `<div class="song-player" id="player-${song.id}"></div><p class="player-status fire-note" role="status" hidden></p><button hidden type="button" class="retry-player">Retry player<span class="sr-only">: ${esc(song.title)}</span></button>` : ''}
</li>`;
    }).join('\n')
};
};
