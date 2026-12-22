const fs = require('node:fs');
const path = require('node:path');
const model = require('./model.js');
const { containsPlace } = require('./boundaries.cjs');
const { renderPage } = require('./render.js');
const { menuHTML } = require('../shared/theme.js');
const shell = require('../scripts/page-shell.cjs');

const ITEM_CATEGORIES = ['fact', 'society', 'freedom', 'current', 'church'];
const SHARED_CATEGORIES = ['fact', 'society', 'freedom', 'current'];
const MEASURE_CATEGORIES = Object.keys(model.MEASURE_LABELS);
const SOURCE_KINDS = [
  'official-statistics',
  'survey-research',
  'religious-freedom-report',
  'news',
  'church-or-ministry',
  'academic',
  'reference',
];
const FORBIDDEN_HOSTS = /(^|\.)(operationworld\.org|joshuaproject\.net|wikipedia\.org)$/i;
const VERSE_REFERENCE = /\b(?:[1-3]\s?)?[A-Z][a-z]+\.?\s\d{1,3}:\d{1,3}\b/;
const DEVOTIONAL =
  /\b(?:let us pray|please pray|pray(?:ing)? (?:for|that|with|about)|we pray|lift (?:them|up) in prayer|prayer requests?|prayer focus(?:es)?)\b/i;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Fixed element ids in the generated page and shared site menu.
const RESERVED_IDS = new Set(
  [...(renderPage(shell, '') + menuHTML).matchAll(/\s(?:id|data-canvas-id)="([^"]+)"/g)].map(([, id]) => id),
);

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function loadData(root = __dirname) {
  const places = readJSON(path.join(root, 'places.json'));
  const world = readJSON(path.join(root, 'world-110m.json'));
  const folder = path.join(root, 'briefings');
  const batches = fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({ file: 'briefings/' + name, ...readJSON(path.join(folder, name)) }));
  return { places, world, batches };
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function has(value) {
  return value !== null && value !== undefined;
}

function httpURL(value) {
  const url = URL.parse(value);
  return url && ['http:', 'https:'].includes(url.protocol) ? url : null;
}

function validate(data) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const { places, world, batches } = data;
  const countries = places.countries || [];
  const cities = places.cities || [];
  const features = new Map(world.features.map((feature) => [feature.id, feature]));

  if (places.selection?.referenceYear !== 2025) fail('Roster must declare reference year 2025');
  if (!countries.length || cities.length !== countries.length)
    fail('Expected a non-empty roster with one city per country or area');
  const placeIds = new Set();
  const countryCodes = new Set();
  const checkCountryCode = ({ iso3 }) => {
    if (typeof iso3 !== 'string' || !/^[A-Z]{3}$/.test(iso3) || countryCodes.has(iso3))
      fail('Invalid or duplicate country ISO3 code: ' + iso3);
    countryCodes.add(iso3);
  };
  for (const place of [...countries, ...cities]) {
    if (!ID.test(place.id) || RESERVED_IDS.has(place.id)) fail('Invalid place id: ' + place.id);
    if (placeIds.has(place.id)) fail('Duplicate place id: ' + place.id);
    placeIds.add(place.id);
    if (!nonEmpty(place.name)) fail(place.id + ' needs a name');
    if (!Array.isArray(place.aliases)) fail(place.id + ' needs an aliases array');
    if (!Number.isFinite(place.population2025) || place.population2025 <= 0) fail(place.id + ' needs a population');
  }
  const exceptionIds = places.selection?.exceptions;
  const exceptions = new Set(Array.isArray(exceptionIds) ? exceptionIds : []);
  if (
    !Array.isArray(exceptionIds) ||
    exceptions.size !== exceptionIds.length ||
    exceptionIds.some((id) => !countries.some((country) => country.id === id))
  )
    fail('Roster exceptions must be distinct country IDs in the roster');
  const next = places.selection?.next;
  const cutoffPopulation = next?.population2025;
  const rankedCountries = countries.filter((country) => !exceptions.has(country.id));
  rankedCountries.forEach((country, index) => {
    if (country.rank !== index + 1) fail(`${country.id} rank ${country.rank} is out of order`);
  });
  countries.forEach((country, index) => {
    checkCountryCode(country);
    if (index && country.rank <= countries[index - 1].rank) fail(`${country.id} rank ${country.rank} is out of order`);
    if (
      exceptions.has(country.id) &&
      (!Number.isInteger(country.rank) || country.rank <= next?.rank || country.population2025 >= cutoffPopulation)
    )
      fail(country.id + ' exception must rank below the first country outside the population cutoff');
    if (index && countries[index - 1].population2025 < country.population2025)
      fail(country.id + ' is more populous than the country ranked above it');
    if (!features.has(country.naturalEarthId)) fail(country.id + ' has no Natural Earth geometry');
    const city = cities.find((row) => row.id === country.cityId);
    if (!city || city.countryId !== country.id) fail(country.id + ' must link to a city that links back');
  });
  if (!nonEmpty(next?.unName)) fail('The next country must have a name');
  if (next) checkCountryCode(next);
  if (!rankedCountries.length || next?.rank !== rankedCountries.length + 1)
    fail('The next country rank must follow the population-ranked roster');
  if (
    !Number.isFinite(cutoffPopulation) ||
    cutoffPopulation <= 0 ||
    cutoffPopulation >= rankedCountries.at(-1)?.population2025
  )
    fail('The next country must have a positive population below the final covered country');
  for (const city of cities) {
    const country = countries.find((row) => row.id === city.countryId);
    if (!country || country.cityId !== city.id) fail(city.id + ' must belong to exactly one roster country');
    if (!(Math.abs(city.latitude) <= 90 && Math.abs(city.longitude) <= 180)) fail(city.id + ' has invalid coordinates');
    if (!(city.runnerUp && city.population2025 > city.runnerUp.population2025))
      fail(city.id + ' must be larger than its recorded runner-up');
    if (country && features.has(country.naturalEarthId)) {
      const feature = features.get(country.naturalEarthId);
      const inside = containsPlace(feature, city.longitude, city.latitude);
      // Simplified 1:110m coastlines can exclude coastal centroids, so allow a small coastal tolerance.
      const near = feature.polygons.some((polygon) =>
        polygon[0].some(([lon, lat]) => Math.hypot(lon - city.longitude, lat - city.latitude) < 1.5),
      );
      if (!inside && !near) fail(city.id + ' coordinates are outside ' + country.id);
    }
  }

  const rosterSourceIds = new Set((places.selection?.sources || []).map((source) => source.id));
  const sources = new Map();
  const used = new Set();
  const profiles = new Map();
  for (const batch of batches) {
    if (!model.parseDate(batch.researchedOn)) fail(batch.file + ' needs researchedOn');
    if (!nonEmpty(batch.coverage)) fail(batch.file + ' needs a coverage statement');
    for (const source of batch.sources || []) {
      if (!ID.test(source.id)) fail('Invalid source id: ' + source.id);
      if (sources.has(source.id) || rosterSourceIds.has(source.id)) fail('Duplicate source id: ' + source.id);
      sources.set(source.id, source);
      const url = httpURL(source.url);
      if (!url) {
        fail(source.id + ' needs a valid http(s) URL');
        continue;
      }
      if (FORBIDDEN_HOSTS.test(url.hostname)) fail(source.id + ' uses a source excluded by reuse policy');
      if (!nonEmpty(source.title) || !nonEmpty(source.publisher)) fail(source.id + ' needs a title and publisher');
      if (!SOURCE_KINDS.includes(source.kind)) fail(source.id + ' has an unknown kind');
      if (source.published !== null && !model.isPartialDate(source.published))
        fail(source.id + ' has an invalid publication date');
      if (has(source.accessedOn) && model.parseDate(source.accessedOn) === null)
        fail(source.id + ' has an invalid access date');
      if (has(source.reuse) && (!httpURL(source.reuse?.termsUrl) || !nonEmpty(source.reuse?.basis)))
        fail(source.id + ' needs a reuse terms URL and basis');
    }
    for (const profile of batch.profiles || []) {
      if (profiles.has(profile.placeId)) fail('Duplicate profile: ' + profile.placeId);
      profiles.set(profile.placeId, { ...profile, researchedOn: batch.researchedOn, batch: batch.file });
    }
  }
  const cite = (owner, refs, required = true) => {
    if (!Array.isArray(refs) || (required && !refs.length)) return fail(owner + ' needs source references');
    for (const ref of refs) {
      if (!sources.has(ref.sourceId) && !rosterSourceIds.has(ref.sourceId))
        fail(owner + ' cites unknown source ' + ref.sourceId);
      else used.add(ref.sourceId);
      if (!nonEmpty(ref.locator)) fail(owner + ' needs a source locator');
    }
  };

  const ids = new Set();
  // Item and measure ids share the page with place articles, generated headings and fixed elements.
  for (const id of placeIds) {
    ids.add(id);
    for (const suffix of ['title', 'context', 'church', 'current', 'concerns', 'focus', 'sources'])
      ids.add(id + '-' + suffix);
  }
  const reserved = (id) => RESERVED_IDS.has(id) || ids.has(id);
  for (const id of placeIds) {
    const profile = profiles.get(id);
    if (!profile) {
      fail('Missing profile: ' + id);
      continue;
    }
    const isCity = cities.some((city) => city.id === id);
    const researched = profile.researchedOn;
    if (!model.parseDate(profile.reviewedOn)) fail(id + ' needs a reviewedOn date');
    else if (model.daysBetween(researched, profile.reviewedOn) < 0) fail(id + ' was reviewed before it was researched');
    if (has(profile.christianResearch)) {
      const research = profile.christianResearch;
      if (model.parseDate(research?.researchedOn) === null) fail(id + ' needs a Christian research date');
      else if (model.daysBetween(researched, research.researchedOn) < 0)
        fail(id + ' Christian research predates the original briefing');
      if (!nonEmpty(research?.note)) fail(id + ' needs a Christian research scope note');
    }
    if (!nonEmpty(profile.context?.summary)) fail(id + ' needs a context summary');
    else if (DEVOTIONAL.test(profile.context.summary)) fail(id + ' context must be neutral');
    cite(id + ' context', profile.context?.sources);

    const items = profile.items || [];
    if (items.length < 4 || items.length > 9) fail(`${id} needs 4-9 briefing items, found ${items.length}`);
    const count = (category) => items.filter((item) => item.category === category).length;
    if (count('fact') < 1) fail(id + ' needs at least one interesting-fact item');
    if (count('church') < 2) fail(id + ' needs at least two church-condition items');
    if (items.filter((item) => SHARED_CATEGORIES.includes(item.category)).length < 3)
      fail(id + ' needs at least three shared items for World overview');
    for (const item of items) {
      const owner = id + ' item ' + item.id;
      if (!ID.test(item.id) || reserved(item.id)) fail('Invalid or duplicate item id: ' + item.id);
      ids.add(item.id);
      if (!ITEM_CATEGORIES.includes(item.category)) fail(owner + ' has an unknown category');
      if (!nonEmpty(item.title) || item.title.length > 100) fail(owner + ' needs a short title');
      if (!nonEmpty(item.summary)) fail(owner + ' needs a summary');
      if (!nonEmpty(item.prayerFocus)) fail(owner + ' needs a prayer focus');
      if (!['place', 'country-context'].includes(item.scope)) fail(owner + ' has an invalid scope');
      if (item.scope === 'country-context' && !isCity) fail(owner + ' uses country context outside a city profile');
      if (SHARED_CATEGORIES.includes(item.category) && (DEVOTIONAL.test(item.title) || DEVOTIONAL.test(item.summary)))
        fail(owner + ' is shared with World overview and must not use devotional framing');
      for (const text of [item.title, item.summary, item.prayerFocus])
        if (VERSE_REFERENCE.test(text || '')) fail(owner + ' appears to cite a Bible verse');
      if (item.category === 'current') {
        if (!model.parseDate(item.eventDate)) fail(owner + ' needs an eventDate');
        else if (model.daysBetween(item.eventDate, researched) < 0) fail(owner + ' is dated after its research date');
      } else if (item.eventDate !== null && item.eventDate !== undefined && !model.parseDate(item.eventDate))
        fail(owner + ' has an invalid eventDate');
      if (item.referenceYear !== null && item.referenceYear !== undefined && !Number.isInteger(item.referenceYear))
        fail(owner + ' has an invalid referenceYear');
      cite(owner, item.sources);
    }
    const recentItems = items.filter(
      (item) => item.category === 'current' && model.freshness(item.eventDate, researched).state === 'recent',
    );
    if (profile.recent?.status === 'found' && !recentItems.length)
      fail(id + ' declares recent reporting but has no current item within the window');
    else if (profile.recent?.status === 'none-found') {
      if (!nonEmpty(profile.recent.note)) fail(id + ' must explain the absence of recent reporting');
      if (recentItems.length) fail(id + ' says none found but has a recent item');
    } else if (profile.recent?.status !== 'found') fail(id + ' needs a recent-reporting status');

    const measures = profile.measures || [];
    for (const measure of measures) {
      const owner = id + ' measure ' + measure.id;
      if (!ID.test(measure.id) || reserved(measure.id)) fail('Invalid or duplicate measure id: ' + measure.id);
      ids.add(measure.id);
      if (!MEASURE_CATEGORIES.includes(measure.category)) fail(owner + ' has an unknown category');
      if (!['reported', 'derived', 'unavailable'].includes(measure.status)) fail(owner + ' has an unknown status');
      if (!['percent', 'people'].includes(measure.unit)) fail(owner + ' has an unknown unit');
      for (const field of ['definition', 'denominator', 'geography'])
        if (!nonEmpty(measure[field])) fail(owner + ' needs ' + field);
      if (!['place', 'country-context'].includes(measure.scope)) fail(owner + ' has an invalid scope');
      const values = [measure.value, measure.low, measure.high].filter((v) => v !== null && v !== undefined);
      if (measure.status === 'unavailable') {
        if (values.length) fail(owner + ' is unavailable but has a value');
        if (!nonEmpty(measure.note)) fail(owner + ' must explain why it is unavailable');
        cite(owner, measure.sources, false);
        continue;
      }
      const range = has(measure.low) || has(measure.high);
      if (range) {
        // A single bound records a published threshold ("more than N" or "less than N").
        const ok =
          (!has(measure.low) || Number.isFinite(measure.low)) &&
          (!has(measure.high) || Number.isFinite(measure.high)) &&
          (!has(measure.low) || !has(measure.high) || measure.low <= measure.high) &&
          !has(measure.value);
        if (!ok) fail(owner + ' needs an ordered low/high range');
      } else if (!Number.isFinite(measure.value)) fail(owner + ' needs a numeric value');
      if (values.some((v) => !Number.isFinite(v) || v < 0)) fail(owner + ' has a negative or invalid value');
      if (measure.unit === 'percent' && values.some((v) => v > 100)) fail(owner + ' percent exceeds 100');
      if (!Number.isInteger(measure.year) || measure.year < 1900 || measure.year > +researched.slice(0, 4))
        fail(owner + ' needs a reference year');
      if (measure.status === 'derived' && !nonEmpty(measure.derivation)) fail(owner + ' needs its derivation');
      cite(owner, measure.sources);
    }
    if (!isCity) {
      if (!measures.some((m) => m.category === 'christian')) fail(id + ' needs a Christian measure (or unavailable)');
      if (!measures.some((m) => m.category === 'evangelical' || m.category === 'born-again'))
        fail(id + ' needs an evangelical or born-again measure (or unavailable status)');
    } else if (!measures.length) fail(id + ' needs at least one city measure (or unavailable status)');
  }
  for (const id of profiles.keys()) if (!placeIds.has(id)) fail('Profile for unknown place: ' + id);
  for (const id of sources.keys()) if (!used.has(id)) fail('Unused source: ' + id);
  return errors;
}

module.exports = { loadData, validate, readJSON, ITEM_CATEGORIES, SHARED_CATEGORIES, DEVOTIONAL };
