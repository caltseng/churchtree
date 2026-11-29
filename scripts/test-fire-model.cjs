const assert = require('node:assert/strict');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');
catalog.validate(data);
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
    copy => { copy.verifiedAt = '2026-11-27T22:02:43.065Z'; }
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
