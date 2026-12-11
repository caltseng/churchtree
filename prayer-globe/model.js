/* Shared Prayer Globe rules used by the build, tests and browser controller. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PrayerGlobeModel = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const DAY = 86400000;
  const RECENT_WINDOW_DAYS = 90;
  const REVIEW_DUE_DAYS = 180;
  const MODES = ['prayer', 'overview'];
  const MEASURE_LABELS = {
    christian: 'Christians',
    catholic: 'Catholics',
    protestant: 'Protestants',
    evangelical: 'Evangelicals',
    'pentecostal-charismatic': 'Pentecostal or charismatic',
    'born-again': 'Born again',
    orthodox: 'Orthodox Christians',
    other: 'Other Christian measure',
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const time = Date.UTC(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10));
    const date = new Date(time);
    return date.toISOString().slice(0, 10) === value ? time : null;
  }

  function isPartialDate(value) {
    return (
      typeof value === 'string' &&
      (/^\d{4}$/.test(value) || (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && true) || parseDate(value) !== null)
    );
  }

  function formatDate(value) {
    if (!value) return 'Date unknown';
    if (/^\d{4}$/.test(value)) return value;
    if (/^\d{4}-\d{2}$/.test(value)) return MONTHS[+value.slice(5) - 1] + ' ' + value.slice(0, 4);
    const time = parseDate(value);
    if (time === null) return value;
    const date = new Date(time);
    return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  }

  function todayISO(now = new Date()) {
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
  }

  function daysBetween(from, to) {
    const a = parseDate(from),
      b = parseDate(to);
    if (a === null || b === null) return null;
    return Math.round((b - a) / DAY);
  }

  // An event is "recent" only while it is within the declared window of the viewer's date.
  function freshness(eventDate, today, windowDays = RECENT_WINDOW_DAYS) {
    const age = daysBetween(eventDate, today);
    if (age === null) return { state: 'undated', label: 'Undated' };
    if (age < 0) return { state: 'background', label: 'Dated ' + formatDate(eventDate) };
    if (age <= windowDays) return { state: 'recent', label: 'Recent · ' + formatDate(eventDate) };
    return {
      state: 'background',
      label: `Earlier development · ${formatDate(eventDate)} (over ${windowDays} days ago)`,
    };
  }

  function reviewState(reviewedOn, today, dueDays = REVIEW_DUE_DAYS) {
    const age = daysBetween(reviewedOn, today);
    if (age === null) return { state: 'unknown', label: 'Review date unknown' };
    if (age > dueDays) return { state: 'due', label: `Last reviewed ${formatDate(reviewedOn)} · review due` };
    return { state: 'current', label: 'Last reviewed ' + formatDate(reviewedOn) };
  }

  function round(value) {
    if (Math.abs(value) >= 10) return String(Math.round(value * 10) / 10).replace(/\.0$/, '');
    return String(Math.round(value * 100) / 100);
  }

  function formatPeople(value) {
    if (value >= 1e9) return round(value / 1e9) + ' billion';
    if (value >= 1e6) return round(value / 1e6) + ' million';
    if (value >= 1e3) return Math.round(value / 1e3).toLocaleString('en-US') + ',000';
    return String(value);
  }

  function formatQuantity(value, unit) {
    return unit === 'percent' ? round(value) + '%' : formatPeople(value);
  }

  function formatMeasure(measure) {
    if (measure.status === 'unavailable') return 'Unavailable';
    const prefix = measure.status === 'derived' ? 'Estimate: ' : '';
    const has = (v) => v !== null && v !== undefined;
    if (has(measure.low) && !has(measure.high))
      return prefix + 'More than ' + formatQuantity(measure.low, measure.unit);
    if (!has(measure.low) && has(measure.high))
      return prefix + 'Less than ' + formatQuantity(measure.high, measure.unit);
    if (has(measure.low) && has(measure.high))
      return prefix + formatQuantity(measure.low, measure.unit) + '–' + formatQuantity(measure.high, measure.unit);
    return prefix + formatQuantity(measure.value, measure.unit);
  }

  function measureLabel(category) {
    return MEASURE_LABELS[category] || category;
  }

  function normalize(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ı/g, 'i')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // Places are {id, name, aliases, type, countryName}; best matches first.
  function search(places, query) {
    const q = normalize(query);
    if (!q) return places.map((place) => place.id);
    const scored = [];
    for (const place of places) {
      const names = [place.name, ...(place.aliases || [])].map(normalize);
      let score = 0;
      for (const name of names) {
        if (name === q) score = Math.max(score, 3);
        else if (name.startsWith(q)) score = Math.max(score, 2);
        else if (name.split(' ').some((word) => word.startsWith(q)) || name.includes(q)) score = Math.max(score, 1);
      }
      if (!score && place.countryName && normalize(place.countryName).startsWith(q)) score = 0.5;
      if (score) scored.push([score, place.id]);
    }
    return scored.sort((a, b) => b[0] - a[0]).map((row) => row[1]);
  }

  function parseState(searchText, hashText) {
    const params = new URLSearchParams(searchText || '');
    const mode = MODES.includes(params.get('mode')) ? params.get('mode') : null;
    const place = decodeURIComponent((hashText || '').replace(/^#/, '')) || null;
    return { mode, place };
  }

  function stateURL(pathname, searchText, mode, place) {
    const params = new URLSearchParams(searchText || '');
    if (mode && mode !== 'prayer') params.set('mode', mode);
    else params.delete('mode');
    const query = params.toString();
    return pathname + (query ? '?' + query : '') + (place ? '#' + encodeURIComponent(place) : '');
  }

  return {
    RECENT_WINDOW_DAYS,
    REVIEW_DUE_DAYS,
    MODES,
    MEASURE_LABELS,
    parseDate,
    isPartialDate,
    formatDate,
    todayISO,
    daysBetween,
    freshness,
    reviewState,
    formatPeople,
    formatMeasure,
    measureLabel,
    normalize,
    search,
    parseState,
    stateURL,
  };
});
