const assert = require('node:assert/strict');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');
catalog.validate(data);
assert.equal(data.requests.length, 15);
assert.deepEqual(data.requests.filter(r => r.reference.book === 'Colossians').map(r => [r.id, r.translation, r.reference.end]),
    [[11, 'NIV', 20], [12, 'ESV', 20], [13, 'NKJV', 18]]);
assert.deepEqual(data.songs.filter(s => s.requestId).map(s => s.requestId), [2, 5, 8]);
assert(!data.songs.find(s => s.title === 'Jeremiah 29').requestId, 'Chapter-only evidence cannot map a precise passage');
assert(!data.requests.some(r => r.reference.book === 'Psalm'), 'No demonstration request');
const rangeSong = data.songs.find(song => song.references.some(ref => ref.end > ref.start));
assert(rangeSong, 'Seed includes a verified range');
for (const query of ['James', 'James 1', 'Jas. 1:3', '  JAMES 1 : 2 - 4 ', 'James1:4', 'James 1:4-8']) {
    assert(catalog.matches(rangeSong, query, rangeSong.styles[0]), query);
}
for (const query of ['James 11', 'James 1:27', 'James 1:0', 'James 1:4-2', 'Joshua 1', '<script>']) {
    assert(!catalog.matches(rangeSong, query, ''), query);
}
assert(!catalog.matches(rangeSong, 'James 1', 'Dubstep'), 'Filters combine');
const unknown = {...rangeSong, references: [], styles: []};
assert(catalog.matches(unknown, '', ''), 'Unknown metadata remains discoverable');
assert(catalog.matches(unknown, '', '__unknown'));
assert(!catalog.matches(unknown, 'James', '__unknown'));
const chapter = data.songs.find(song => song.references.some(ref => ref.start === null));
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
    copy => { copy.songs[0].requestId = 1; copy.songs[0].mappingEvidence = 'Similar title'; },
    copy => { copy.songs[0].references = [copy.requests[10].reference]; copy.songs[0].requestId = 11; copy.songs[0].mappingEvidence = 'Passage only'; },
    copy => { copy.songs[2].mappingEvidence = ''; }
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
assert(!rendered.cards.includes('<img') && !rendered.cards.includes('<script'));
assert(!rendered.options.includes('<script') && rendered.options.includes('&lt;script'));
assert(!rendered.requests.includes('<script') && rendered.requests.includes('&lt;script'));
console.log('Word Made Fire reference/range/unknown/combined-filter/provider guards: passed');
