(function (root) {
    'use strict';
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
    function validate(data) {
        if (!providerUrl(data.playlistUrl, 'playlist') || !/^\d{4}-\d{2}-\d{2}$/.test(data.verifiedOn) || !Array.isArray(data.songs)) throw Error('Invalid catalog source');
        const ids = new Set();
        for (const song of data.songs) {
            songUrl(song.id);
            if (ids.has(song.id) || typeof song.title !== 'string' || !song.title.trim() ||
                !Array.isArray(song.references) || !Array.isArray(song.styles) ||
                song.styles.some(style => typeof style !== 'string' || !style.trim() || style === '__unknown') ||
                ![null, 'suno'].includes(song.embed)) throw Error('Invalid catalog song: ' + song.id);
            ids.add(song.id);
            for (const ref of song.references) {
                if (typeof ref.book !== 'string' || !/^[1-3]?\s*[A-Za-z]+(?: [A-Za-z]+)*$/.test(ref.book) ||
                    !Number.isInteger(ref.chapter) || ref.chapter < 1 ||
                    !((ref.start === null && ref.end === null) ||
                    (Number.isInteger(ref.start) && ref.start > 0 && Number.isInteger(ref.end) && ref.end >= ref.start))) throw Error('Invalid Bible reference: ' + song.id);
            }
        }
        return data;
    }
    function bookKey(book) {
        const key = book.toLowerCase().replace(/[.\s]/g, '');
        return ({jas: 'james', jms: 'james', jam: 'james', jer: 'jeremiah', josh: 'joshua'})[key] || key;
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
    function matches(song, query, style) {
        return (!query.trim() || song.references.some(ref => referenceMatches(ref, query))) &&
            (!style || (style === '__unknown' ? !song.styles.length : song.styles.includes(style)));
    }
    function referenceLabel(ref) {
        return ref.book + ' ' + ref.chapter + (ref.start === null ? ' (verses unconfirmed)' :
            ':' + ref.start + (ref.end === ref.start ? '' : '-' + ref.end));
    }
    const api = {validate, providerUrl, songUrl, embedUrl, matches, referenceMatches, referenceLabel};
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FireCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
