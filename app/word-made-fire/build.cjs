const { esc } = require('../shared/html-escape.js');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const catalog = require('./catalog.js');
const imageManifest = require('../../static/assets/word-made-fire/optimized/manifest.json');
const shell = require('../scripts/page-shell.cjs');
const videoCatalog = require('./videos.cjs');
function bookTile(book, abbreviation, count) {
  if (!abbreviation) throw Error('Missing book abbreviation: ' + book);
  const countLabel = count ? count + (count === 1 ? ' song' : ' songs') : 'no songs';
  const id = 'book-count-' + (book ? book.toLowerCase().replaceAll(' ', '-') : 'all');
  return `<label class="book-tile" title="${esc(book || 'All books')} (${countLabel})">
<input class="sr-only" type="radio" name="book" value="${esc(book)}" aria-label="${esc(book || 'All books')}" aria-describedby="${id}"${book && count === 0 ? ' disabled' : ''}${book ? '' : ' checked'}>
<span class="book-tile-face"><span>${esc(abbreviation)}</span><span id="${id}" class="book-count"><span aria-hidden="true">${count}</span><span class="sr-only">${countLabel}</span></span></span></label>`;
}
module.exports = function buildFire(input) {
  const receipt = input?.playback?.sourceReceipt;
  const repo = path.resolve(__dirname, '../..');
  if (
    receipt?.file !== 'word-made-fire/source-export-20261201.receipt' ||
    createHash('sha256')
      .update(fs.readFileSync(path.join(repo, 'app', receipt.file), 'utf8').replaceAll('\r\n', '\n'))
      .digest('hex') !== receipt.sha256
  )
    throw Error('Original Suno export receipt changed');
  const data = catalog.validate(input);
  const videos = videoCatalog.validate(require('./videos.json'), data.songs);
  const styleLabels = new Map();
  const styleKeysBySong = new Map(
    data.songs.map((song) => {
      const keys = song.styles.map((label) => {
        const key = catalog.styleKey(label);
        if (!styleLabels.has(key)) styleLabels.set(key, label);
        return key;
      });
      return [song.id, [...new Set(keys)]];
    }),
  );
  const waves =
    '<div class="song-waves" aria-hidden="true">' +
    Array.from(
      { length: 12 },
      (_, index) =>
        `<i style="--wave-height:${35 + Math.round(Math.abs(Math.sin(index * 0.65)) * 60)}%;--wave-delay:${-index * 0.18}s"></i>`,
    ).join('') +
    '</div>';
  return {
    bookTiles:
      bookTile('', 'All', data.songs.length) +
      catalog
        .bookCounts(data.songs)
        .map(
          (group) =>
            `<div class="book-group" role="group" aria-label="${esc(group.label)}"><p class="fire-note">${esc(group.label)}</p><div class="book-grid">${group.books
              .map(({ book, abbreviation, count }) => bookTile(book, abbreviation, count))
              .join('')}</div></div>`,
        )
        .join(''),
    options: [...styleLabels.keys()]
      .sort()
      .map((key) => `<option value="${esc(key)}">${esc(styleLabels.get(key))}</option>`)
      .join(''),
    count: data.songs.length,
    playlistUrl: data.playlistUrl,
    cards: data.songs
      .map((song) => {
        const recording = data.delivery.songs.find((recording) => recording.sunoId === song.id);
        const url = catalog.songUrl(song.id),
          audio = catalog.audioUrl(song.id, recording.sha256);
        const request = data.requests.find((request) => request.id === song.requestId);
        const reference = song.references.length
          ? song.references.map((ref) => esc(catalog.referenceLabel(ref))).join('; ')
          : 'Verse reference unconfirmed';
        const style = song.styles.length ? song.styles.map(esc).join(' / ') : 'Style unconfirmed';
        let artwork =
          '<img src="../assets/word-made-fire/optimized/mark.webp" width="36" height="36" alt="Word Made Fire">';
        if (song.artwork) {
          const file = catalog.artworkPath(song);
          const hash = createHash('sha256')
            .update(fs.readFileSync(path.join(repo, 'static', file)))
            .digest('hex');
          if (hash !== song.artwork.sha256) throw Error('Suno artwork bytes do not match provenance: ' + song.id);
          const derivative = imageManifest.covers[song.id];
          if (
            !derivative ||
            derivative.sourceSha256 !== hash ||
            createHash('sha256')
              .update(fs.readFileSync(path.join(repo, 'static', derivative.file)))
              .digest('hex') !== derivative.sha256
          ) {
            throw Error('Suno thumbnail does not match its source: ' + song.id);
          }
          artwork = `<img class="song-artwork" data-src="../${derivative.file}" width="256" height="256" alt="${esc(song.title)} artwork from Suno" decoding="async">`;
        }
        return `<li class="song-card" data-references="${esc(JSON.stringify(song.references))}" data-styles="${esc(JSON.stringify(song.styles))}" data-style-keys="${esc(JSON.stringify(styleKeysBySong.get(song.id)))}">
<div class="song-cover">${waves}<div class="song-front">
${artwork}
${song.artwork ? '' : '<p class="fire-note">Suno artwork unavailable.</p>'}
</div>
<details class="song-details"><summary><span class="sr-only">Details: ${esc(song.title)}</span></summary>
<div class="song-back" tabindex="0" aria-label="Metadata: ${esc(song.title)}">
<p class="liner-label">Liner notes</p>
<p>${reference} &middot; ${style}.</p>
${request ? '<p class="fire-note">Requested inspiration: ' + esc(request.inspiration) + '. ' + esc(request.descriptors) + '.</p>' : ''}
</div></details>
</div>
<div class="song-caption">
<h3><a href="${esc(url)}">${esc(song.title)}<span class="song-source" aria-hidden="true"> &nearr;</span><span class="sr-only"> on Suno</span></a></h3>
<p>${reference}</p>
<div class="song-caption-footer">
<p class="song-genre fire-note">${style}</p>
<div class="song-controls">${videoCatalog.control(
          song,
          videos.find((video) => video.songId === song.id),
        )}<button hidden type="button" class="share-song icon-button" aria-label="Share: ${esc(song.title)}" title="Share"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2"/></svg></button><button hidden type="button" class="open-player icon-button" data-audio-url="${esc(audio)}" data-audio-version="${recording.sha256}" data-song-id="${song.id}" data-title="${esc(song.title)}" aria-controls="global-player" aria-label="Play: ${esc(song.title)}" title="Play"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4v16l14-8z" fill="currentColor"/></svg></button></div>
</div>
<p class="share-status fire-note" role="status"></p>
</div>
</li>`;
      })
      .join('\n'),
  };
};

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const values = module.exports(require('./data.cjs'));
  const template = fs.readFileSync(path.join(root, 'templates/word-made-fire.html'), 'utf8');
  const parts = {};
  const page = template.replace(/<!--fire-(\w+)-->([\s\S]*?)<!--\/fire-\1-->\n?/g, (_, key, markup) => {
    parts[key] = markup;
    return '';
  });
  const html = page
    .replace('{{header}}', () =>
      shell.header({
        className: 'fire-dock',
        pageName: 'Word Made Fire',
        pageNameHtml: parts.name,
        content: parts.background + parts.actions + parts.intro,
        skipTarget: 'main',
        skipLabel: 'Skip to Word Made Fire',
      }),
    )
    .replace('{{info}}', () => shell.iconLabel('info', 'Info'))
    .replace('{{filters}}', () => shell.iconLabel('filters', 'Filters'))
    .replace(/\{\{fire-(\w+)\}\}/g, (_, key) => {
      if (!Object.hasOwn(values, key)) throw new Error('Unknown Fire template field: ' + key);
      return values[key];
    })
    .replace('{{head}}', () =>
      shell.head({
        title: 'Word Made Fire',
        description: 'Short Bible verses set to music. Listen to the Word Made Fire playlist.',
        canonical: `https://${shell.domain}/word-made-fire/`,
        siteName: 'Word Made Fire',
        icon: 'assets/word-made-fire/optimized/poster.png',
        themeScript: false,
      }),
    );
  fs.mkdirSync(path.join(root, 'word-made-fire'), { recursive: true });
  fs.writeFileSync(path.join(root, 'word-made-fire/index.html'), html);
  console.log('Built Word Made Fire: ' + values.count + ' songs.');
}
