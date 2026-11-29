(function (root) {
    'use strict';
    const bookGroups = [
        {label: 'Old Testament', books: [
            'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy',
            'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel', '1 Kings', '2 Kings',
            '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job',
            'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah',
            'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel',
            'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah',
            'Haggai', 'Zechariah', 'Malachi'
        ]},
        {label: 'New Testament', books: [
            'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians',
            '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians',
            '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy',
            'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter',
            '1 John', '2 John', '3 John', 'Jude', 'Revelation'
        ]}
    ];
    const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    function providerUrl(value, kind) {
        return typeof value === 'string' && new RegExp('^https://suno\\.com/' + kind + '/[0-9a-f-]+$').test(value) &&
            idPattern.test(value.split('/').pop());
    }
    function songUrl(id) {
        if (!idPattern.test(id)) throw Error('Invalid Suno song ID');
        return 'https://suno.com/song/' + id;
    }
    function embedUrl(song) {
        return song.embed === 'suno' ? songUrl(song.id).replace('/song/', '/embed/') : null;
    }
    function artworkPath(song) {
        songUrl(song.id);
        return 'assets/word-made-fire/' + song.id + '.jpeg';
    }
    function validReference(ref) {
        return ref && typeof ref.book === 'string' && /^[1-3]?\s*[A-Za-z]+(?: [A-Za-z]+)*$/.test(ref.book) &&
            Number.isInteger(ref.chapter) && ref.chapter > 0 &&
            ((ref.start === null && ref.end === null) ||
            (Number.isInteger(ref.start) && ref.start > 0 && Number.isInteger(ref.end) && ref.end >= ref.start));
    }
    function sameReference(a, b) {
        return bookKey(a.book) === bookKey(b.book) && a.chapter === b.chapter && a.start === b.start && a.end === b.end;
    }
    function validate(data) {
        if (!providerUrl(data.playlistUrl, 'playlist') || !/^\d{4}-\d{2}-\d{2}$/.test(data.verifiedOn) || !Array.isArray(data.songs)) throw Error('Invalid catalog source');
        if (typeof data.verifiedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.verifiedAt) ||
            !Number.isFinite(Date.parse(data.verifiedAt)) || data.verifiedAt.slice(0, 10) !== data.verifiedOn) throw Error('Invalid catalog retrieval time');
        const ids = new Set();
        if (!Array.isArray(data.requests) || !Array.isArray(data.productionBrief) ||
            !data.productionBrief.length || data.productionBrief.some(text => typeof text !== 'string' || !text.trim()) ||
            typeof data.requestSource !== 'string' || !data.requestSource.trim()) throw Error('Invalid owner brief');
        const requestIds = new Set();
        for (const request of data.requests) {
            if (!Number.isInteger(request.id) || request.id < 1 || requestIds.has(request.id) ||
                !validReference(request.reference) || request.reference.start === null ||
                !['NIV', 'ESV', 'NKJV'].includes(request.translation) ||
                ['suggestedTitle', 'inspiration', 'descriptors'].some(key => typeof request[key] !== 'string' || !request[key].trim())) throw Error('Invalid owner request');
            requestIds.add(request.id);
        }
        for (const song of data.songs) {
            songUrl(song.id);
            if (ids.has(song.id) || typeof song.title !== 'string' || !song.title.trim() ||
                !Array.isArray(song.references) || !Array.isArray(song.styles) ||
                song.styles.some(style => typeof style !== 'string' || !style.trim() || style === '__unknown') ||
                ![null, 'suno'].includes(song.embed)) throw Error('Invalid catalog song: ' + song.id);
            ids.add(song.id);
            if (song.artwork === null) {
                if (typeof song.artworkGap !== 'string' || !song.artworkGap.trim()) throw Error('Missing artwork gap evidence: ' + song.id);
            } else if (!song.artwork ||
                song.artwork.sourceUrl !== 'https://cdn2.suno.ai/image_large_' + song.id + '.jpeg' ||
                !/^[a-f0-9]{64}$/.test(song.artwork.sha256) ||
                typeof song.artwork.verifiedAt !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(song.artwork.verifiedAt) ||
                !Number.isFinite(Date.parse(song.artwork.verifiedAt))) throw Error('Invalid or mismatched Suno artwork: ' + song.id);
            for (const ref of song.references) {
                if (!validReference(ref)) throw Error('Invalid Bible reference: ' + song.id);
            }
            if (song.requestId !== undefined) {
                const request = data.requests.find(request => request.id === song.requestId);
                if (!request || typeof song.mappingEvidence !== 'string' || !song.mappingEvidence.trim() ||
                    !song.references.some(ref => sameReference(ref, request.reference)) ||
                    data.requests.filter(other => sameReference(other.reference, request.reference)).length !== 1) throw Error('Ambiguous or unsupported owner mapping: ' + song.id);
            }
        }
        return data;
    }
    function bookKey(book) {
        const key = book.toLowerCase().replace(/[.\s]/g, '');
        return ({jas: 'james', jms: 'james', jam: 'james', jer: 'jeremiah', josh: 'joshua', psalm: 'psalms'})[key] || key;
    }
    function hasBook(song, book) {
        return song.references.some(ref => bookKey(ref.book) === bookKey(book));
    }
    function bookCounts(songs) {
        return bookGroups.map(group => ({
            label: group.label,
            books: group.books.map(book => ({book, count: songs.filter(song => hasBook(song, book)).length}))
        }));
    }
    function referenceMatches(ref, query) {
        const match = query.trim().replace(/[\u2013\u2014]/g, '-').match(/^([1-3]?\s*[a-z.]+(?:\s+[a-z.]+)*)(?:\s*(\d+)(?:\s*:\s*(\d+)(?:\s*-\s*(\d+))?)?)?$/i);
        if (!match || bookKey(ref.book) !== bookKey(match[1])) return false;
        if (match[2] && ref.chapter !== Number(match[2])) return false;
        if (!match[3]) return true;
        const start = Number(match[3]), end = Number(match[4] || match[3]);
        // A chapter-only source does not establish any particular verse.
        return start > 0 && end >= start && ref.start !== null && ref.start <= end && ref.end >= start;
    }
    function matches(song, query, style, book = '') {
        return (!query.trim() || song.references.some(ref => referenceMatches(ref, query))) &&
            (!style || (style === '__unknown' ? !song.styles.length : song.styles.includes(style))) &&
            (!book || hasBook(song, book));
    }
    function referenceLabel(ref) {
        return ref.book + ' ' + ref.chapter + (ref.start === null ? ' (verses unconfirmed)' :
            ':' + ref.start + (ref.end === ref.start ? '' : '-' + ref.end));
    }
    const api = {validate, providerUrl, songUrl, embedUrl, artworkPath, matches, referenceMatches, referenceLabel, bookCounts};
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FireCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
