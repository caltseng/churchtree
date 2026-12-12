(function (root) {
  'use strict';
  const groups = [
    {
      label: 'Old Testament',
      books: [
        ['Genesis', 'Gen'],
        ['Exodus', 'Exod'],
        ['Leviticus', 'Lev'],
        ['Numbers', 'Num'],
        ['Deuteronomy', 'Deut'],
        ['Joshua', 'Josh'],
        ['Judges', 'Judg'],
        ['Ruth', 'Ruth'],
        ['1 Samuel', '1 Sam'],
        ['2 Samuel', '2 Sam'],
        ['1 Kings', '1 Kgs'],
        ['2 Kings', '2 Kgs'],
        ['1 Chronicles', '1 Chr'],
        ['2 Chronicles', '2 Chr'],
        ['Ezra', 'Ezra'],
        ['Nehemiah', 'Neh'],
        ['Esther', 'Esth'],
        ['Job', 'Job'],
        ['Psalms', 'Ps', 'Psalm'],
        ['Proverbs', 'Prov'],
        ['Ecclesiastes', 'Eccl'],
        ['Song of Solomon', 'Song'],
        ['Isaiah', 'Isa'],
        ['Jeremiah', 'Jer'],
        ['Lamentations', 'Lam'],
        ['Ezekiel', 'Ezek'],
        ['Daniel', 'Dan'],
        ['Hosea', 'Hos'],
        ['Joel', 'Joel'],
        ['Amos', 'Amos'],
        ['Obadiah', 'Obad'],
        ['Jonah', 'Jonah'],
        ['Micah', 'Mic'],
        ['Nahum', 'Nah'],
        ['Habakkuk', 'Hab'],
        ['Zephaniah', 'Zeph'],
        ['Haggai', 'Hag'],
        ['Zechariah', 'Zech'],
        ['Malachi', 'Mal'],
      ],
    },
    {
      label: 'New Testament',
      books: [
        ['Matthew', 'Matt'],
        ['Mark', 'Mark'],
        ['Luke', 'Luke'],
        ['John', 'John'],
        ['Acts', 'Acts'],
        ['Romans', 'Rom'],
        ['1 Corinthians', '1 Cor'],
        ['2 Corinthians', '2 Cor'],
        ['Galatians', 'Gal'],
        ['Ephesians', 'Eph'],
        ['Philippians', 'Phil'],
        ['Colossians', 'Col'],
        ['1 Thessalonians', '1 Thess'],
        ['2 Thessalonians', '2 Thess'],
        ['1 Timothy', '1 Tim'],
        ['2 Timothy', '2 Tim'],
        ['Titus', 'Titus'],
        ['Philemon', 'Phlm'],
        ['Hebrews', 'Heb'],
        ['James', 'Jas', 'Jms', 'Jam'],
        ['1 Peter', '1 Pet'],
        ['2 Peter', '2 Pet'],
        ['1 John', '1 John'],
        ['2 John', '2 John'],
        ['3 John', '3 John'],
        ['Jude', 'Jude'],
        ['Revelation', 'Rev'],
      ],
    },
  ].map((group) => ({
    label: group.label,
    books: group.books.map(([book, abbreviation, ...aliases]) => ({ book, abbreviation, aliases })),
  }));
  const normalize = (value) => value.toLowerCase().replace(/[.\s]/g, '');
  const keys = new Map();
  for (const { books } of groups) {
    for (const { book, abbreviation, aliases } of books) {
      for (const name of [book, abbreviation, ...aliases]) keys.set(normalize(name), normalize(book));
    }
  }
  function bookKey(book) {
    const key = normalize(book);
    return keys.get(key) || key;
  }
  const api = { groups, bookKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FireBooks = api;
})(typeof window !== 'undefined' ? window : globalThis);
