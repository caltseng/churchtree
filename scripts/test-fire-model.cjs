const assert = require('node:assert/strict');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');
catalog.validate(data);
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const buildFire = require('./build-fire.cjs');
const images = require('../assets/word-made-fire/optimized/manifest.json');
for (const song of data.songs) {
    assert(song.artwork, 'Every current song has verified source artwork: ' + song.id);
    const bytes = fs.readFileSync(path.join(__dirname, '..', catalog.artworkPath(song)));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), song.artwork.sha256, song.title + ' original source bytes');
    const html = buildFire({...data, songs: [song]}).cards;
    const thumbnail = images.covers[song.id];
    assert.equal(thumbnail.sourceSha256, song.artwork.sha256, 'Derivative traces to exact original');
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', thumbnail.file))).digest('hex'), thumbnail.sha256);
    assert(html.includes(`src="../${thumbnail.file}?v=${thumbnail.sha256}"`), 'Exact-song content-versioned thumbnail');
    assert(html.includes(song.title + ' artwork from Suno'), 'Source image has a track-specific label');
    assert(!html.includes('src="../assets/word-made-fire/optimized/poster.png"'), 'No branded substitute on a sourced track');
}
const noArtwork = structuredClone(data);
noArtwork.songs[0].artwork = null;
noArtwork.songs[0].artworkGap = 'Verified song page and approved playlist had no usable artwork at retrieval.';
assert(buildFire(noArtwork).cards.includes('Suno artwork unavailable.'), 'An evidenced gap retains a labelled existing fallback');
delete noArtwork.songs[0].artworkGap;
assert.throws(() => catalog.validate(noArtwork), /gap evidence/);
const wrongBytes = structuredClone(data);
wrongBytes.songs[0].artwork.sha256 = '0'.repeat(64);
assert.throws(() => buildFire(wrongBytes), /bytes do not match provenance/);
const expectedBooks = [
    'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi',
    'Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'
].map(names => names.split('|'));
const groups = catalog.bookCounts(data.songs);
const definitions = require('../word-made-fire/books.js').groups.flatMap(group => group.books);
const syntheticSongs = definitions.map(({book}) => ({
    references: [{book, chapter: 1, start: 2, end: 4}], styles: ['rock']
}));
for (const {book, abbreviation} of definitions) {
    const idsFor = (songs, query) => songs.map((song, index) => catalog.matches(song, query, '') ? index : -1).filter(index => index !== -1);
    for (const songs of [data.songs, syntheticSongs]) {
        for (const suffix of ['', ' 1', ' 1:3', ' 1:4-8']) {
            assert.deepEqual(idsFor(songs, abbreviation + suffix), idsFor(songs, book + suffix), abbreviation + suffix);
            assert.deepEqual(idsFor(songs, abbreviation.toUpperCase() + '.' + suffix), idsFor(songs, book + suffix), abbreviation + ' with period');
        }
    }
    const ownSong = syntheticSongs.find(song => song.references[0].book === book);
    assert(catalog.matches(ownSong, abbreviation.replaceAll(' ', '') + '1:3', 'rock', book), abbreviation + ' compact reference');
    assert(!catalog.matches(ownSong, abbreviation + ' 1:4-2', 'rock'), 'Reversed range rejected');
    assert(!catalog.matches(ownSong, abbreviation, 'jazz', book), 'Style restriction preserved');
}
assert(!/productionBrief|requestSource|suggestedTitle/.test(fs.readFileSync(path.join(__dirname, '../word-made-fire/catalog.js'), 'utf8')),
    'Browser model excludes build-only owner brief validation');
assert.equal((fs.readFileSync(path.join(__dirname, '../word-made-fire/controller.js'), 'utf8')
    .match(/document\.addEventListener\('pointerdown'/g) || []).length, 1, 'Single outside-interaction listener');
assert.deepEqual(groups.map(group => group.label), ['Old Testament', 'New Testament']);
assert.deepEqual(groups.map(group => group.books.map(entry => entry.book)), expectedBooks, 'Exact supplied names and order');
assert.deepEqual(groups.map(group => group.books.length), [39, 27]);
const counts = Object.fromEntries(groups.flatMap(group => group.books.map(({book, count}) => [book, count])));
assert.deepEqual(Object.fromEntries(Object.entries(counts).filter(([, count]) => count)),
    {Joshua: 1, Jeremiah: 1, Ezekiel: 4, '1 Corinthians': 2, '2 Corinthians': 1, James: 3, Revelation: 1});
assert.equal(counts.Colossians, 0, 'Unmatched requests do not count as songs');
for (const book of expectedBooks.flat()) {
    assert.equal(data.songs.filter(song => catalog.matches(song, '', '', book)).length, counts[book]);
}
const multi = {references: [
    {book: 'James', chapter: 1, start: 2, end: 4},
    {book: 'Jas.', chapter: 3, start: 16, end: 18},
    {book: 'Psalm', chapter: 23, start: 1, end: 1},
    {book: '2 Corinthians', chapter: 12, start: 9, end: 9}
], styles: ['rock']};
const multiCounts = Object.fromEntries(catalog.bookCounts([multi, {references: [], styles: []}])
    .flatMap(group => group.books.map(({book, count}) => [book, count])));
assert.equal(multiCounts.James, 1, 'Repeated references count one song, including aliases');
assert.equal(multiCounts.Psalms, 1, 'Singular Psalm metadata matches the canonical Psalms choice');
assert.equal(multiCounts['1 Corinthians'], 0, 'Numbered books remain distinct');
assert.equal(multiCounts['2 Corinthians'], 1);
assert(catalog.matches(multi, 'Jas. 1:3', 'rock', 'James'));
assert(catalog.matches(multi, '', '', 'Psalms'));
assert(!catalog.matches(multi, 'James 1:3', 'rock', '1 Corinthians'));
assert(!catalog.matches(multi, 'James 1:3', 'jazz', 'James'));
assert(!catalog.matches({references: [], styles: []}, '', '', 'James'));
const bookTiles = require('./build-fire.cjs')(data).bookTiles;
assert.equal((bookTiles.match(/type="radio"/g) || []).length, 67, '66 canonical books and All');
assert(bookTiles.includes('title="Colossians (no songs)"'));
assert(bookTiles.includes('title="Joshua (1 song)"'));
assert(bookTiles.includes('title="Ezekiel (4 songs)"'));
assert.equal(data.requests.length, 15);
assert.deepEqual(data.requests.filter(r => r.reference.book === 'Colossians').map(r => [r.id, r.translation, r.reference.end]),
    [[11, 'NIV', 20], [12, 'ESV', 20], [13, 'NKJV', 18]]);
assert.deepEqual([...new Set(data.songs.map(s => s.requestId))].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 15], 'All uniquely corresponding owner requests are mapped, not only exact suggested titles');
for (const song of data.songs) {
    const request = data.requests.find(r => r.id === song.requestId);
    assert.deepEqual(song.references, [request.reference]);
    assert(catalog.matches(song, catalog.referenceLabel(request.reference), song.styles[0]));
}
const jeremiah = data.songs.find(s => s.title === 'Jeremiah 29');
assert(catalog.matches(jeremiah, 'Jer 29:7', ''), 'Owner-supplied verse is filterable on the actual card');
assert(!catalog.matches(jeremiah, 'Jer 29:11', ''), 'Owner mapping does not invent other verses');
assert(!data.songs.some(s => [11, 12, 13].includes(s.requestId)), 'Absent Colossians recordings are not guessed');
assert(!data.requests.some(r => r.reference.book === 'Psalm'), 'No demonstration request');
const rangeSong = data.songs.find(song => song.requestId === 5);
assert(rangeSong, 'Seed includes a verified range');
for (const query of ['James', 'James 1', 'Jas. 1:3', '  JAMES 1 : 2 - 4 ', 'James1:4', 'James 1:4-8']) {
    assert(catalog.matches(rangeSong, query, rangeSong.styles[0]), query);
}
for (const query of ['James 11', 'James 1:27', 'James 1:0', 'James 1:4-2', 'Joshua 1', '<script>']) {
    assert(!catalog.matches(rangeSong, query, ''), query);
}
assert(!catalog.matches(rangeSong, 'James 1', 'dubstep'), 'Filters combine');
const unknown = {...rangeSong, references: [], styles: []};
assert(catalog.matches(unknown, '', ''), 'Unknown metadata remains discoverable');
assert(catalog.matches(unknown, '', '__unknown'));
assert(!catalog.matches(unknown, 'James', '__unknown'));
const chapter = {...rangeSong, references: [{book: 'Jeremiah', chapter: 29, start: null, end: null}]};
assert(catalog.matches(chapter, 'Jer 29', ''));
assert(!catalog.matches(chapter, 'Jer 29:11', ''), 'Chapter metadata must not invent verse coverage');
assert.equal(catalog.embedUrl({...rangeSong, embed: null}), null);
for (const url of ['javascript:alert(1)', 'https://suno.com.evil.test/embed/' + rangeSong.id,
    'https://user@suno.com/embed/' + rangeSong.id, 'http://suno.com/embed/' + rangeSong.id,
    catalog.embedUrl(rangeSong) + '?autoplay=1', catalog.embedUrl(rangeSong) + '#x',
    'https://suno.com/embed/../../evil']) {
    assert(!catalog.providerUrl(url, 'embed'), url);
}
for (const mutate of [
    copy => { copy.songs[0].id = '../evil'; },
    copy => { copy.playlistUrl = 'https://evil.test/playlist/' + rangeSong.id; },
    copy => { copy.songs[0].embed = 'https://evil.test'; },
    copy => { copy.songs[0].references = [{book: 'James', chapter: 1, start: 4, end: 2}]; },
    copy => { copy.songs.push(copy.songs[0]); },
    copy => { copy.requests[0].translation = 'guessed'; },
    copy => { copy.requests.push(copy.requests[0]); },
    copy => { copy.songs[0].requestId = 2; copy.songs[0].mappingEvidence = 'Similar title'; },
    copy => { copy.songs[0].references = [copy.requests[10].reference]; copy.songs[0].requestId = 11; copy.songs[0].mappingEvidence = 'Passage only'; },
    copy => { copy.songs[2].mappingEvidence = ''; },
    copy => { copy.verifiedAt = 'not a retrieval time'; },
    copy => { copy.verifiedAt = '2026-11-27T22:02:43.065Z'; },
    copy => { copy.songs[0].artwork = copy.songs[1].artwork; },
    copy => { copy.songs[0].artwork.sourceUrl += '?unverified'; },
    copy => { copy.songs[0].artwork.sourceUrl = 'https://evil.test/image.jpeg'; },
    copy => { copy.songs[0].artwork.sha256 = ''; },
    copy => { copy.songs[0].artwork.verifiedAt = 'unverified'; },
    copy => { delete copy.songs[0].artwork; }
]) {
    const copy = structuredClone(data);
    mutate(copy);
    assert.throws(() => catalog.validate(copy));
}
const malicious = structuredClone(data);
malicious.songs[0].title = '<img src=x onerror=alert(1)>';
malicious.songs[0].styles = ['"><script>alert(1)</script>'];
malicious.requests[0].suggestedTitle = '<script>unsafe</script>';
const rendered = require('./build-fire.cjs')(malicious);
assert(rendered.cards.includes('&lt;img'), 'Song title rendered as text');
assert(rendered.cards.includes('alt="&lt;img src=x onerror=alert(1)&gt; artwork from Suno"'), 'Artwork label escapes the title');
assert(!rendered.cards.includes('<img src=x') && !rendered.cards.includes('<script'));
assert(!rendered.options.includes('<script') && rendered.options.includes('&lt;script'));
assert.equal(rendered.requests, '', 'Internal production/request bookkeeping is not rendered publicly');
for (const song of data.songs) {
    const html = require('./build-fire.cjs')({...data, songs: [song]}).cards;
    assert(html.includes(catalog.referenceLabel(song.references[0])), 'Reference is rendered on the card');
    assert(!/owner|NIV|unverified|mapping evidence/i.test(html), 'No per-card provenance or translation caveats');
    assert(html.includes(catalog.songUrl(song.id)) && html.includes(catalog.embedUrl(song)));
    assert(html.includes('<h3><a href="' + catalog.songUrl(song.id)), 'Actual title is the source link');
    assert(html.includes('class="open-player"') && html.includes('<svg'), 'Accessible integrated play icon');
}
console.log('Word Made Fire reference/range/unknown/combined-filter/provider guards: passed');
