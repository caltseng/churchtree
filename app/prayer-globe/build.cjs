const fs = require('node:fs');
const path = require('node:path');
const { esc } = require('../shared/html-escape.js');
const shell = require('../scripts/page-shell.cjs');
const model = require('./model.js');
const globe = require('./globe.js');
const { loadData, validate, SHARED_CATEGORIES } = require('./data.cjs');

const SECTION_TITLES = {
  context: 'Place context',
  church: 'Christians and church life',
  current: 'Current developments',
  concerns: 'Key concerns',
  focus: 'Prayer focuses',
  sources: 'Research notes and sources',
};

function index(data) {
  const sources = new Map();
  for (const source of data.places.selection.sources)
    sources.set(source.id, { ...source, kind: 'official-statistics' });
  for (const batch of data.batches) for (const source of batch.sources) sources.set(source.id, source);
  const profiles = new Map();
  for (const batch of data.batches)
    for (const profile of batch.profiles)
      profiles.set(profile.placeId, { ...profile, researchedOn: batch.researchedOn });
  const countries = new Map(data.places.countries.map((row) => [row.id, row]));
  const cities = new Map(data.places.cities.map((row) => [row.id, row]));
  return { sources, profiles, countries, cities };
}

function sourceDetailId(profileId, sourceId) {
  return `source_detail_${profileId}_${sourceId}`;
}

function countryContextClaimId(profileId, measureId) {
  return `country_context_${profileId}_${measureId}`;
}

function citations(refs, sourceNumbers, profileId) {
  if (!refs || !refs.length) return '';
  const links = refs.map(({ sourceId }) => {
    const id = esc(sourceDetailId(profileId, sourceId));
    return `<a class="source-note-link" href="#${id}" aria-labelledby="${id}">[${sourceNumbers.get(sourceId)}]</a>`;
  });
  return `<p class="cite">${refs.length > 1 ? 'Sources' : 'Source'}: ${links.join('; ')}</p>`;
}

function scopeTag(scope) {
  return scope === 'country-context' ? '<span class="scope-tag">Country context</span>' : '';
}

function renderItem(item, sourceNumbers, profileId) {
  const dated =
    item.category === 'current'
      ? `<p class="freshness" data-event-date="${esc(item.eventDate)}">Reported ${esc(model.formatDate(item.eventDate))}</p>`
      : item.referenceYear
        ? `<p class="freshness background">Background · ${esc(item.referenceYear)}</p>`
        : '';
  return `<div class="briefing-item" id="${esc(item.id)}" tabindex="-1" data-category="${esc(item.category)}"><h4>${esc(item.title)}${scopeTag(item.scope)}</h4>${dated}<p>${esc(item.summary)}</p>${citations(item.sources, sourceNumbers, profileId)}</div>`;
}

function renderMeasure(measure, sourceNumbers, profileId, claimId = measure.id) {
  const value = model.formatMeasure(measure);
  const meta = [measure.denominator, measure.geography, measure.year].filter(Boolean).map(esc).join(' · ');
  return `<li class="measure" id="${esc(claimId)}" tabindex="-1" data-status="${esc(measure.status)}" data-category="${esc(measure.category)}"><span class="measure-label">${esc(model.measureLabel(measure.category))}${scopeTag(measure.scope)}</span> <strong class="measure-value">${esc(value)}</strong>${measure.status === 'unavailable' ? ' <span class="measure-meta">Not established; not zero.</span>' : ` <span class="measure-meta">${meta}</span>`}${citations(measure.sources, sourceNumbers, profileId)}</li>`;
}

function renderMeasures(measures, sourceNumbers, profileId, claimIdFor = (measure) => measure.id) {
  return `<ul class="measures">${measures.map((measure) => renderMeasure(measure, sourceNumbers, profileId, claimIdFor(measure))).join('')}</ul>`;
}

function renderProfile(place, type, ctx) {
  const profile = ctx.profiles.get(place.id);
  const country = type === 'country' ? place : ctx.countries.get(place.countryId);
  const city = type === 'country' ? ctx.cities.get(place.cityId) : place;
  const items = profile.items;
  const byCategory = (...categories) => items.filter((item) => categories.includes(item.category));
  const populationSource = type === 'country' ? 'un-wup-2025-f01' : 'un-wup-2025-f21';
  const populationText =
    type === 'country'
      ? `${model.formatPeople(place.population2025)} people (mid-2025, UN estimate, national total${country.iso3 === 'CHN' ? ', excluding Hong Kong, Macao and Taiwan' : ''})`
      : `${model.formatPeople(place.population2025)} people (mid-2025, UN “city” under the Degree of Urbanisation: the contiguous dense urban area, not municipal limits)`;
  const links =
    type === 'country'
      ? `<p class="profile-links">Largest city: <a href="#${esc(city.id)}" data-place-link="${esc(city.id)}">${esc(city.name)}</a></p>`
      : `<p class="profile-links">City in <a href="#${esc(country.id)}" data-place-link="${esc(country.id)}">${esc(country.name)}</a>${place.capital ? ' · Capital' : ''}</p>`;
  const id = esc(place.id);
  const section = (key, body, extraClass = '') =>
    `<section class="profile-section ${extraClass}" aria-labelledby="${id}-${key}"><h3 id="${id}-${key}">${esc(SECTION_TITLES[key])}</h3>${body}</section>`;
  const recentNote =
    profile.recent.status === 'none-found'
      ? `<p class="empty-state">No qualifying recent reporting was established for the 90 days before ${esc(model.formatDate(profile.researchedOn))}; see the research notes below.</p>`
      : '';
  const countryMeasures = type === 'city' ? ctx.profiles.get(country.id).measures : [];
  const claimReferences = [];
  const addClaimReferences = (claimId, claimLabel, refs, prayerOnly = false) => {
    for (const ref of refs || []) claimReferences.push({ ...ref, claimId, claimLabel, prayerOnly });
  };
  addClaimReferences(`${place.id}-population`, 'Population estimate', [
    {
      sourceId: populationSource,
      locator: type === 'country' ? 'Sheet Total, 2025' : 'Sheet Data, 2025, city code ' + place.unCityCode,
    },
  ]);
  addClaimReferences(`${place.id}-context-summary`, 'Place context', profile.context.sources);
  for (const item of items) addClaimReferences(item.id, item.title, item.sources, item.category === 'church');
  for (const measure of profile.measures)
    addClaimReferences(measure.id, model.measureLabel(measure.category), measure.sources, true);
  for (const measure of countryMeasures)
    addClaimReferences(
      countryContextClaimId(place.id, measure.id),
      `Country context: ${model.measureLabel(measure.category)} (${country.name})`,
      measure.sources,
      true,
    );
  const sharedReferences = claimReferences.filter((ref) => !ref.prayerOnly);
  const prayerReferences = claimReferences.filter((ref) => ref.prayerOnly);
  const usedSources = [...new Set([...sharedReferences, ...prayerReferences].map((ref) => ref.sourceId))].map((sid) =>
    ctx.sources.get(sid),
  );
  const sharedSources = new Set(sharedReferences.map((ref) => ref.sourceId));
  const sourceNumbers = new Map(usedSources.map((source, index) => [source.id, index + 1]));
  const researchNotes = [];
  const addNote = (claimId, claimLabel, term, text, prayerOnly = false) => {
    if (text) researchNotes.push({ claimId, claimLabel, term, text, prayerOnly });
  };
  const addMeasureNotes = (measure, claimId, claimLabel) => {
    addNote(claimId, claimLabel, 'Category definition', measure.definition, true);
    addNote(
      claimId,
      claimLabel,
      'Status',
      measure.status === 'derived'
        ? 'Derived estimate'
        : measure.status === 'reported'
          ? 'Reported by source'
          : 'Unavailable',
      true,
    );
    addNote(claimId, claimLabel, 'Calculation', measure.derivation, true);
    addNote(claimId, claimLabel, 'Uncertainty', measure.uncertainty, true);
    addNote(claimId, claimLabel, 'Supporting note', measure.note, true);
  };
  for (const measure of profile.measures) addMeasureNotes(measure, measure.id, model.measureLabel(measure.category));
  for (const measure of countryMeasures)
    addMeasureNotes(
      measure,
      countryContextClaimId(place.id, measure.id),
      `Country context: ${model.measureLabel(measure.category)} (${country.name})`,
    );
  if (items.some((item) => item.category === 'church') || profile.measures.length || countryMeasures.length)
    addNote(
      `${place.id}-church`,
      'Church statistics',
      'Category definitions',
      'The categories follow each publisher’s definitions; they are census or survey classifications, not judgments of anyone’s faith.',
      true,
    );
  if (profile.recent.status === 'none-found')
    addNote(`${place.id}-current`, 'Current developments', 'Recent-reporting review', profile.recent.note);
  const renderNotes = (notes) =>
    notes.length
      ? `<ul class="research-note-list">${notes
          .map(
            (note) =>
              `<li><a href="#${esc(note.claimId)}">${esc(note.claimLabel)}</a> · ${esc(note.term)}: ${esc(note.text)}</li>`,
          )
          .join('')}</ul>`
      : '<p>No additional supporting notes for this mode.</p>';
  const notesList = `<div class="overview-only">${renderNotes(researchNotes.filter((note) => !note.prayerOnly))}</div><div class="prayer-only">${renderNotes(researchNotes)}</div>`;
  const focusNote = items.some((item) => item.prayerFocus)
    ? '<details class="prayer-only"><summary>About prayer focuses</summary><p>These are editorial suggestions drawn from the reporting above, not written prayers.</p></details>'
    : '';
  const sourceList = usedSources
    .map((source) => {
      const visibility = sharedSources.has(source.id) ? '' : ' class="prayer-only"';
      const licenseUrls = {
        'CC BY 3.0 IGO': 'https://creativecommons.org/licenses/by/3.0/igo/',
        'CC-BY-SA IGO 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/igo/',
      };
      const license = source.license
        ? ` License: <a href="${licenseUrls[source.license] || esc(source.url)}">${esc(source.license)}</a>.`
        : '';
      const id = esc(sourceDetailId(place.id, source.id));
      return `<li${visibility}><a id="${id}" href="${esc(source.url)}">${esc(source.title)}</a>. ${esc(source.publisher)}${source.published ? ', ' + esc(model.formatDate(source.published)) : ''}.${license}</li>`;
    })
    .join('');
  const sourceLocators = usedSources
    .map((source) => {
      const sourceReferences = claimReferences.filter((ref) => ref.sourceId === source.id);
      const locators = sourceReferences
        .map(
          (ref) =>
            `<li${ref.prayerOnly ? ' class="prayer-only"' : ''}><a href="#${esc(ref.claimId)}">${esc(ref.claimLabel)}</a>: ${esc(ref.locator)}</li>`,
        )
        .join('');
      const visibility = sourceReferences.some((ref) => !ref.prayerOnly) ? '' : ' class="prayer-only"';
      return `<li${visibility}><strong>${esc(source.title)}</strong><ul class="source-locators">${locators}</ul></li>`;
    })
    .join('');
  const church =
    '<p class="caveat">Statistics use publisher-defined categories.</p>' +
    (profile.measures.length ? renderMeasures(profile.measures, sourceNumbers, place.id) : '') +
    (countryMeasures.length
      ? `<details class="country-context-measures"><summary>Country context: ${esc(country.name)} figures</summary>${renderMeasures(
          countryMeasures.map((m) => ({ ...m, scope: 'country-context' })),
          sourceNumbers,
          place.id,
          (measure) => countryContextClaimId(place.id, measure.id),
        )}</details>`
      : '') +
    byCategory('church')
      .map((item) => renderItem(item, sourceNumbers, place.id))
      .join('');
  const focuses = items
    .map((item) => `<li><a href="#${esc(item.id)}">${esc(item.title)}</a>: ${esc(item.prayerFocus)}</li>`)
    .join('');
  const label = type === 'country' ? `Country · population rank ${place.rank}` : `Largest city of ${country.name}`;
  return `<article class="profile" id="${id}" data-place="${id}" data-type="${type}" aria-labelledby="${id}-title">
<header class="profile-header"><p class="eyebrow">${esc(label)}</p><h2 id="${id}-title" tabindex="-1">${esc(place.name)}</h2>${links}
<p class="profile-dates">Researched ${esc(model.formatDate(profile.researchedOn))} · <span class="review-state" data-reviewed="${esc(profile.reviewedOn)}">Last reviewed ${esc(model.formatDate(profile.reviewedOn))}</span></p></header>
${section(
  'context',
  `<p class="population" id="${id}-population" tabindex="-1">${esc(populationText)}</p>${citations([{ sourceId: populationSource }], sourceNumbers, place.id)}<p id="${id}-context-summary" tabindex="-1">${esc(profile.context.summary)}</p>${citations(profile.context.sources, sourceNumbers, place.id)}${byCategory(
    'fact',
  )
    .map((item) => renderItem(item, sourceNumbers, place.id))
    .join('')}`,
)}
${section('church', church, 'prayer-only')}
${section(
  'current',
  recentNote +
    byCategory('current')
      .map((item) => renderItem(item, sourceNumbers, place.id))
      .join(''),
)}
${section(
  'concerns',
  byCategory('society', 'freedom')
    .map((item) => renderItem(item, sourceNumbers, place.id))
    .join('') || '<p class="empty-state">No additional concerns are listed beyond the developments above.</p>',
)}
${section('focus', `<ul class="focus-list">${focuses}</ul>`, 'prayer-only')}
${section(
  'sources',
  `<p>Research date: ${esc(model.formatDate(profile.researchedOn))}. Developments are labelled recent only within ${model.RECENT_WINDOW_DAYS} days of today; older items stay as dated background.</p><ol class="source-list">${sourceList}</ol><details class="profile-research"><summary>Supporting notes and claim locators for ${esc(place.name)} <span class="overview-only">(${researchNotes.filter((note) => !note.prayerOnly).length} notes, ${sharedSources.size} sources)</span><span class="prayer-only">(${researchNotes.length} notes, ${usedSources.length} sources)</span></summary><div class="research-details"><h4>Supporting notes</h4>${notesList}<h4>Source claim locators</h4><ol class="source-locators">${sourceLocators}</ol>${focusNote}</div></details>`,
)}
</article>`;
}

function coverageTable(data, ctx) {
  const categories = [
    'christian',
    'protestant',
    'evangelical',
    'born-again',
    'pentecostal-charismatic',
    'catholic',
    'orthodox',
  ];
  const rows = [];
  for (const country of data.places.countries)
    for (const place of [country, ctx.cities.get(country.cityId)]) {
      const measures = ctx.profiles.get(place.id).measures;
      const cells = categories.map((category) => {
        const found = measures.filter((m) => m.category === category);
        if (!found.length) return '<td>—</td>';
        const status = found.some((m) => m.status === 'reported')
          ? 'Reported'
          : found.some((m) => m.status === 'derived')
            ? 'Estimate'
            : 'Unavailable';
        return `<td>${status}</td>`;
      });
      rows.push(`<tr><th scope="row"><a href="#${esc(place.id)}">${esc(place.name)}</a></th>${cells.join('')}</tr>`);
    }
  return `<div class="table-scroll"><table class="coverage"><caption>Spiritual-statistics coverage by profile. “—” means no measure of that category was recorded; “Unavailable” means it was researched and not established.</caption><thead><tr><th scope="col">Place</th>${categories
    .map((c) => `<th scope="col">${esc(model.measureLabel(c))}</th>`)
    .join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function publicData(data, ctx) {
  const covered = new Set(data.places.countries.map((c) => c.naturalEarthId));
  return {
    schemaVersion: 1,
    recentWindowDays: model.RECENT_WINDOW_DAYS,
    countries: data.places.countries.map((c) => {
      const feature = data.world.features.find((f) => f.id === c.naturalEarthId);
      const [lon, lat] = globe.featureCentre(feature);
      return {
        id: c.id,
        name: c.name,
        aliases: c.aliases,
        featureId: c.naturalEarthId,
        cityId: c.cityId,
        centre: [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100],
      };
    }),
    cities: data.places.cities.map((c) => ({
      id: c.id,
      name: c.name,
      aliases: c.aliases,
      countryId: c.countryId,
      longitude: c.longitude,
      latitude: c.latitude,
    })),
    features: data.world.features.map((f) => ({
      id: f.id,
      name: f.name,
      covered: covered.has(f.id),
      polygons: f.polygons,
    })),
  };
}

const ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="icon-play" d="M8 5v14l11-7z"/><path class="icon-pause" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v2H5z"/></svg>',
  reset:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.7 9h2.1A5 5 0 1 0 12 7v3L7.5 6 12 2z"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h2v2H4zm4 0h12v2H8zM4 11h2v2H4zm4 0h12v2H8zm-4 5h2v2H4zm4 0h12v2H8z"/></svg>',
};

function renderEntry(origin, places) {
  const url = `${origin}/prayer-globe/`;
  const links = (fragment, id = '') =>
    `<a${id} href="${url}${fragment}">Christian prayer</a> · <a href="${url}?mode=overview${fragment}">World overview</a>`;
  const targets = places
    .map(
      (place) => `<p class="place-entry" id="${esc(place.id)}">${esc(place.name)}: ${links('#' + esc(place.id))}</p>`,
    )
    .join('\n');
  return `<!doctype html>
<html lang="en"><head>${shell.head({
    title: 'Prayer globe · Main Branch',
    description: 'Open the Prayer Globe and its sourced briefings on the content server.',
    canonical: `https://${shell.domain}/prayer-globe/`,
    themeScript: false,
  })}
<meta name="referrer" content="no-referrer">
<style>main{max-width:42rem;margin:2rem auto;padding:0 1rem}.place-entry{display:none}.place-entry:target{display:block}main:has(.place-entry:target) #default-entry{display:none}</style>
</head><body>${shell.header({ className: 'site-header', skipTarget: 'main', skipLabel: 'Skip to briefing links' })}
<main id="main" tabindex="-1">
<h1>Prayer globe</h1>
<p>Open the globe and briefings on the content server.</p>
<p id="default-entry">${links('', ' id="globe-entry-link"')}</p>
<noscript>${targets}</noscript>
</main>
<script>
const globeDestination = new URL(document.getElementById('globe-entry-link').href);
globeDestination.search = location.search;
globeDestination.hash = location.hash;
location.replace(globeDestination.href);
</script>
</body></html>`;
}

function build() {
  const data = loadData();
  const errors = validate(data);
  if (errors.length) throw new Error('Prayer globe data is invalid:\n' + errors.join('\n'));
  const ctx = index(data);
  const directory = data.places.countries
    .map((country) => {
      const city = ctx.cities.get(country.cityId);
      return `<li class="directory-country"><a href="#${esc(country.id)}" data-place-link="${esc(country.id)}">${esc(country.name)}</a> <a class="city-link" href="#${esc(city.id)}" data-place-link="${esc(city.id)}">${esc(city.name)}</a></li>`;
    })
    .join('');
  const profiles = data.places.countries
    .flatMap((country) => [
      renderProfile(country, 'country', ctx),
      renderProfile(ctx.cities.get(country.cityId), 'city', ctx),
    ])
    .join('\n');
  const selection = data.places.selection;
  const roster = data.places.countries
    .map((c) => {
      const city = ctx.cities.get(c.cityId);
      return `<tr><td>${c.rank}</td><th scope="row">${esc(c.unName)}</th><td>${esc(model.formatPeople(c.population2025))}</td><td>${esc(city.unName)} (${esc(model.formatPeople(city.population2025))})</td><td>${esc(city.runnerUp.unName)} (${esc(model.formatPeople(city.runnerUp.population2025))})</td></tr>`;
    })
    .join('');
  const coverageNotes = data.batches.map((batch) => `<li>${esc(batch.coverage)}</li>`).join('');
  const countryCount = data.places.countries.length;
  const html = `<!doctype html>
<html lang="en"><head>${shell.head({
    title: 'Prayer globe · Main Branch',
    description: `Spin a globe of the ${countryCount} most populous countries and their largest cities. Read sourced briefings in World overview or Christian prayer mode.`,
    canonical: `https://${shell.domain}/prayer-globe/`,
  })}
<meta name="referrer" content="no-referrer">
<link rel="stylesheet" href="globe.css">
<script defer src="content-config.js"></script><script defer src="../shared/content-client.js"></script><script defer src="../shared/search-normalize.js"></script><script defer src="model.js"></script><script defer src="globe.js"></script><script defer src="controller.js"></script>
</head><body data-mode="prayer">${shell.header({
    className: 'site-header',
    tagline: true,
    skipTarget: 'main',
    skipLabel: 'Skip to globe briefings',
    content: '<a class="info-link" href="#about">Info</a>',
  })}
<main id="main" tabindex="-1">
<div class="globe-heading"><h1><span class="prayer-only">Prayer globe</span><span class="overview-only">World globe</span></h1>
<p class="intro"><span class="overview-only">Interesting facts, recent developments and key concerns for the ${countryCount} most populous countries and their largest cities.</span><span class="prayer-only">Sourced briefings on the ${countryCount} most populous countries and their largest cities, with church context and prayer focuses.</span></p></div>
<nav class="briefing-mode-links" aria-label="Briefing mode"><a class="overview-only" href="./">Christian prayer</a><a class="prayer-only" href="?mode=overview">World overview</a></nav>
<div class="globe-toolbar" id="globe-toolbar" hidden>
<div class="mode-toggle" role="group" aria-label="Briefing mode"><button type="button" data-mode-choice="overview" aria-pressed="false">World overview</button><button type="button" data-mode-choice="prayer" aria-pressed="true">Christian prayer</button></div>
<div class="search-box"><label for="place-search" class="visually-hidden">Search countries and cities</label><input id="place-search" type="search" placeholder="Search countries and cities" autocomplete="off" aria-describedby="search-status"></div>
</div>
<p id="globe-status" class="visually-hidden" role="status"></p>
<div class="globe-layout">
<section class="globe-stage" id="globe" aria-label="Interactive globe" hidden>
<canvas id="globe-canvas" tabindex="0" role="img" aria-label="Interactive globe. Drag or use arrow keys to rotate, plus and minus to zoom, Enter to open the place at the centre. Use search or the place list for every briefing." aria-describedby="globe-help"></canvas>
<div class="globe-tooltip" id="globe-tooltip" hidden></div>
<div class="globe-controls" role="group" aria-label="Globe controls">
<button type="button" id="spin-toggle" aria-pressed="false" aria-label="Automatic rotation" title="Automatic rotation">${ICONS.play}</button>
<button type="button" id="zoom-in" aria-label="Zoom in" title="Zoom in">${ICONS.plus}</button>
<button type="button" id="zoom-out" aria-label="Zoom out" title="Zoom out">${ICONS.minus}</button>
<button type="button" id="reset-view" aria-label="Reset view" title="Reset view">${ICONS.reset}</button>
<button type="button" id="show-list" aria-label="All places" title="All places">${ICONS.list}</button>
</div>
<p id="globe-help" class="globe-legend"><span class="swatch covered"></span>Briefing <span class="swatch city"></span>City briefing <span class="swatch none"></span>No briefing yet<span class="legend-hint">. Zoom in to see city names.</span></p>
</section>
<div class="briefing-panel" id="briefing">
<nav id="directory" class="directory" aria-labelledby="directory-title"><h2 id="directory-title">All places</h2><p id="search-status" class="search-status" role="status">${data.places.countries.length} countries and their largest cities.</p><ol class="place-list" id="place-list">${directory}</ol></nav>
<button type="button" class="close-briefing" id="close-briefing" aria-label="Close briefing and show all places" title="All places" hidden>${ICONS.close}</button>
<div id="profiles" class="profiles">
${profiles}
</div>
</div>
</div>
<section id="about" class="about" aria-labelledby="about-heading"><h2 id="about-heading">Sources and methods</h2>
<p>Places: United Nations, <a href="https://population.un.org/wup/">World Urbanization Prospects 2025</a> (CC BY 3.0 IGO), consistent with World Population Prospects 2024. Boundaries: <a href="https://www.naturalearthdata.com/">Natural Earth</a> 1:110m Admin 0 v5.1.2, public domain. Boundaries are for navigation, not a statement on disputed borders.</p>
<p>Briefings were researched on ${esc(model.formatDate(data.batches[0].researchedOn))} from the sources cited beside each claim. Summaries are original; they are not copied reporting.</p>
<details><summary>How places were chosen</summary><p>${esc(selection.countryRule)}</p><p>${esc(selection.cityRule)} The next country, ${esc(selection.next.unName)}, had ${esc(model.formatPeople(selection.next.population2025))} people. Exceptions: ${selection.exceptions.length ? selection.exceptions.map(esc).join('; ') : 'none'}.</p><ul>${selection.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
<div class="table-scroll"><table><caption>Roster (UN names, mid-2025)</caption><thead><tr><th scope="col">Rank</th><th scope="col">Country</th><th scope="col">Population</th><th scope="col">Largest city</th><th scope="col">Next-largest city</th></tr></thead><tbody>${roster}</tbody></table></div>
<p>${selection.sources.map((s) => `<a href="${esc(s.url)}">${esc(s.title)}</a>`).join(' · ')}</p></details>
<details><summary>Freshness and review</summary><p>Each development shows its event or report date. It is labelled recent only within ${model.RECENT_WINDOW_DAYS} days of today and then becomes dated background. Research dates never change when the site is rebuilt. A briefing older than ${model.REVIEW_DUE_DAYS} days since review is marked as due for review.</p></details>
<details class="prayer-only"><summary>Spiritual statistics: definitions and coverage</summary><p>Christian, Protestant, evangelical, Pentecostal or charismatic, and born-again figures are kept separate and use each publisher’s definition, denominator, geography and year. Survey shares of adults are never applied to whole populations, and national figures are never applied to cities; city pages show them only as country context. “Unavailable” means the figure was researched but not established; it does not mean zero.</p>${coverageTable(data, ctx)}<ul>${coverageNotes}</ul></details>
<details><summary>Reuse and limits</summary><p>No Operation World or Joshua Project content is used. Sources are cited for verification; citation does not imply their endorsement. World overview hides the Christian layer of church statistics and suggested focuses. The mode is part of the address so you can link directly to it.</p></details>
<p><a href="#main">Return to globe</a> · <a href="../#explore">All Main Branch explorations</a></p>
</section>
</main></body></html>
`;
  const bundle = JSON.stringify(publicData(data, ctx))
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  // Fallback copy, loaded only when the Go content service is unreachable.
  fs.writeFileSync(
    path.join(__dirname, 'public-data.js'),
    '// Generated prayer globe navigation and geometry. Do not edit by hand.\nwindow.PRAYER_GLOBE_DATA = ' +
      bundle +
      ';\n',
  );
  // Served by the Go content service as the release's prayer-globe resource.
  const contentDir = path.resolve(__dirname, '../../.tmp/content');
  fs.mkdirSync(contentDir, { recursive: true });
  fs.writeFileSync(path.join(contentDir, 'prayer-globe.json'), bundle);
  fs.writeFileSync(path.join(__dirname, 'index.html'), html.replace(/^[ \t]+|[ \t]+$/gm, ''));
  console.log(`Built prayer globe: ${ctx.profiles.size} profiles, ${ctx.sources.size} sources.`);
}

module.exports = { build, renderEntry, renderProfile, index, publicData };
if (require.main === module) build();
