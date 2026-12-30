(function (root) {
  'use strict';
  const books = typeof module !== 'undefined' && module.exports ? require('./books.js') : root.FireBooks;
  const { bookKey } = books;
  const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  function providerUrl(value, kind) {
    return (
      typeof value === 'string' &&
      new RegExp('^https://suno\\.com/' + kind + '/[0-9a-f-]+$').test(value) &&
      idPattern.test(value.split('/').pop())
    );
  }
  function songUrl(id) {
    if (!idPattern.test(id)) throw Error('Invalid Suno song ID');
    return 'https://suno.com/song/' + id;
  }
  function audioUrl(id, version = null) {
    songUrl(id);
    if (version !== null && (typeof version !== 'string' || !/^[a-f0-9]{64}$/.test(version)))
      throw Error('Invalid audio version');
    return (
      'https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/' +
      id +
      '/audio.mp3' +
      (version === null ? '' : '?v=' + version)
    );
  }
  function artworkPath(song) {
    songUrl(song.id);
    return 'assets/word-made-fire/' + song.id + '.jpeg';
  }
  function hasBook(song, book) {
    return song.references.some((ref) => bookKey(ref.book) === bookKey(book));
  }
  function bookCounts(songs) {
    return books.groups.map((group) => ({
      label: group.label,
      books: group.books.map(({ book, abbreviation }) => ({
        book,
        abbreviation,
        count: songs.filter((song) => hasBook(song, book)).length,
      })),
    }));
  }
  function referenceMatches(ref, query) {
    const match = query
      .trim()
      .replace(/[\u2013\u2014]/g, '-')
      .match(/^([1-3]?\s*[a-z.]+(?:\s+[a-z.]+)*)(?:\s*(\d+)(?:\s*:\s*(\d+)(?:\s*-\s*(\d+))?)?)?$/i);
    if (!match || bookKey(ref.book) !== bookKey(match[1])) return false;
    if (match[2] && ref.chapter !== Number(match[2])) return false;
    if (!match[3]) return true;
    const start = Number(match[3]),
      end = Number(match[4] || match[3]);
    // A chapter-only source does not establish any particular verse.
    return start > 0 && end >= start && ref.start !== null && ref.start <= end && ref.end >= start;
  }
  function styleKey(label) {
    return label.trim().toLowerCase();
  }
  function matches(song, query, style, book = '') {
    return (
      (!query.trim() || song.references.some((ref) => referenceMatches(ref, query))) &&
      (!style || (style === '__unknown' ? !song.styleKeys.length : song.styleKeys.includes(style))) &&
      (!book || hasBook(song, book))
    );
  }
  function referenceLabel(ref) {
    return (
      ref.book +
      ' ' +
      ref.chapter +
      (ref.start === null ? ' (verses unconfirmed)' : ':' + ref.start + (ref.end === ref.start ? '' : '-' + ref.end))
    );
  }
  const api = { providerUrl, songUrl, audioUrl, artworkPath, matches, referenceLabel, bookCounts, styleKey };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    api.validate = require('./validate.cjs');
  } else root.FireCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
