(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('../shared/html-escape.js'), require('./model.js'));
  else root.PrayerGlobeRender = factory(root.HTMLEscape, root.PrayerGlobeModel);
})(globalThis, function (htmlEscape, model) {
  'use strict';
  const { esc, citationMarker } = htmlEscape;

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

  function populationSourceId(isCity) {
    return isCity ? 'un-wup-2025-f21' : 'un-wup-2025-f01';
  }

  function indexFragments(ctx) {
    const fragments = new Map();
    for (const [id, profile] of ctx.profiles) {
      const city = ctx.cities.get(id);
      const countryMeasures = city ? ctx.profiles.get(city.countryId).measures : [];
      const claims = [...profile.items, ...profile.measures];
      const sourceIds = new Set([
        populationSourceId(Boolean(city)),
        ...profile.context.sources.map((ref) => ref.sourceId),
      ]);
      for (const claim of [...claims, ...countryMeasures]) for (const ref of claim.sources) sourceIds.add(ref.sourceId);
      for (const suffix of ['title', 'population', 'context-summary', ...Object.keys(SECTION_TITLES)])
        fragments.set(`${id}-${suffix}`, id);
      for (const claim of claims) fragments.set(claim.id, id);
      for (const measure of countryMeasures) fragments.set(countryContextClaimId(id, measure.id), id);
      for (const sourceId of sourceIds) fragments.set(sourceDetailId(id, sourceId), id);
    }
    return fragments;
  }

  function scopeTag(scope) {
    return scope === 'country-context' ? '<span class="scope-tag">Country context</span>' : '';
  }

  function renderItem(item, citations) {
    const dated =
      item.category === 'current'
        ? `<p class="freshness" data-event-date="${esc(item.eventDate)}">Reported ${esc(model.formatDate(item.eventDate))}</p>`
        : item.referenceYear
          ? `<p class="freshness background">Background · ${esc(item.referenceYear)}</p>`
          : '';
    return `<div class="briefing-item" id="${esc(item.id)}" tabindex="-1" data-category="${esc(item.category)}"><h4>${esc(item.title)}${scopeTag(item.scope)}</h4>${dated}<p>${esc(item.summary)}${citations(item.sources)}</p></div>`;
  }

  function renderMeasure(measure, citations, claimId) {
    const value = model.formatMeasure(measure);
    const meta = [measure.denominator, measure.geography, measure.year].filter(Boolean).map(esc).join(' · ');
    return `<li class="measure" id="${esc(claimId)}" tabindex="-1" data-status="${esc(measure.status)}" data-category="${esc(measure.category)}"><span class="measure-label">${esc(model.measureLabel(measure.category))}${scopeTag(measure.scope)}</span> <strong class="measure-value">${esc(value)}</strong> <span class="measure-meta">${measure.status === 'unavailable' ? 'Not established; not zero.' : meta}${citations(measure.sources)}</span></li>`;
  }

  function renderMeasures(measures, citations, claimIdFor = (measure) => measure.id) {
    return `<ul class="measures">${measures.map((measure) => renderMeasure(measure, citations, claimIdFor(measure))).join('')}</ul>`;
  }

  function renderProfile(place, type, ctx, today) {
    const profile = ctx.profiles.get(place.id);
    const country = type === 'country' ? place : ctx.countries.get(place.countryId);
    const city = type === 'country' ? ctx.cities.get(place.cityId) : place;
    const items = profile.items;
    const byCategory = (...categories) => items.filter((item) => categories.includes(item.category));
    const populationSource = populationSourceId(type === 'city');
    const populationText =
      type === 'country'
        ? `${model.formatPeople(place.population2025)} people (mid-2025, UN estimate, national total${country.iso3 === 'CHN' ? ', excluding Hong Kong, Macao and Taiwan' : ''})`
        : `${model.formatPeople(place.population2025)} people (mid-2025, UN “city” under the Degree of Urbanisation: the contiguous dense urban area, not municipal limits)`;
    const links =
      type === 'country'
        ? `<p class="profile-links">Largest city: <a href="#${esc(city.id)}" data-place-link="${esc(city.id)}">${esc(city.name)}</a></p>`
        : `<p class="profile-links">City in <a href="#${esc(country.id)}" data-place-link="${esc(country.id)}">${esc(country.name)}</a>${place.capital ? ' · Flagged as a capital in UN city data' : ''}</p>`;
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
    const citations = (refs) =>
      refs?.length
        ? '&nbsp;' +
          [...new Set(refs.map((ref) => ref.sourceId))]
            .map((id) =>
              citationMarker(
                sourceNumbers.get(id),
                sourceDetailId(place.id, id),
                ctx.sources.get(id).publisher,
                'source-note-link',
              ),
            )
            .join('')
        : '';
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
          'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
          'CC-BY-SA IGO 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/igo/',
          'Licence Ouverte / Open Licence 2.0': 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0',
        };
        const license = source.license
          ? ` License: <a href="${licenseUrls[source.license] || esc(source.url)}">${esc(source.license)}</a>.`
          : '';
        const id = esc(sourceDetailId(place.id, source.id));
        const url = esc(source.url);
        const date = source.published
          ? esc(model.formatDate(source.published))
          : source.accessedOn
            ? 'publication date not stated'
            : '';
        if (/^Pew Research Center(?:$| \()/.test(source.publisher)) {
          return `<li value="${sourceNumbers.get(source.id)}"${visibility}>&ldquo;${esc(source.title)}.&rdquo; Pew Research Center, Washington, D.C.${date ? ` (${date})` : ''} <a id="${id}" href="${url}">${url}</a>${license}</li>`;
        }
        return `<li value="${sourceNumbers.get(source.id)}"${visibility}><a id="${id}" href="${url}">${esc(source.title)}</a>. ${esc(source.publisher)}${date ? ', ' + date : ''}.${license}</li>`;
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
        const access = source.accessedOn ? `<p>Accessed ${esc(model.formatDate(source.accessedOn))}.</p>` : '';
        const reuse = source.reuse
          ? `<p><a href="${esc(source.reuse.termsUrl)}">Reuse terms</a>: ${esc(source.reuse.basis)}</p>`
          : '';
        return `<li${visibility}><strong>${esc(source.title)}</strong>${access}${reuse}<ul class="source-locators">${locators}</ul></li>`;
      })
      .join('');
    const christianResearch = profile.christianResearch
      ? `<p class="christian-research">${esc(profile.christianResearch.note)}</p>`
      : '';
    const church =
      christianResearch +
      '<p class="caveat">Statistics use publisher-defined categories.</p>' +
      (profile.measures.length ? renderMeasures(profile.measures, citations) : '') +
      (countryMeasures.length
        ? `<details class="country-context-measures"><summary>Country context: ${esc(country.name)} figures</summary>${renderMeasures(
            countryMeasures.map((m) => ({ ...m, scope: 'country-context' })),
            citations,
            (measure) => countryContextClaimId(place.id, measure.id),
          )}</details>`
        : '') +
      byCategory('church')
        .map((item) => renderItem(item, citations))
        .join('');
    const focuses = items
      .map(
        (item) =>
          `<li>${esc(item.prayerFocus)} <a class="focus-context" href="#${esc(item.id)}" aria-label="Context: ${esc(item.title)}" title="${esc(item.title)}">Context</a>${citations(item.sources)}</li>`,
      )
      .join('');
    const label = type === 'country' ? `Country · population rank ${place.rank}` : `Largest city of ${country.name}`;
    const { updatedOn, reviewDue } = model.briefingFreshness(profile, today);
    return `<article class="profile" id="${id}" data-place="${id}" data-type="${type}" aria-labelledby="${id}-title">
<header class="profile-header"><p class="eyebrow">${esc(label)}</p><h2 id="${id}-title" tabindex="-1">${esc(place.name)}</h2>${links}
<p class="profile-dates">Updated <time datetime="${esc(updatedOn)}">${esc(model.formatDate(updatedOn))}</time>${reviewDue ? ' · <span class="review-due">review due</span>' : ''}</p></header>
${section(
  'context',
  `<p class="population" id="${id}-population" tabindex="-1">${esc(populationText)}${citations([{ sourceId: populationSource }])}</p><p id="${id}-context-summary" tabindex="-1">${esc(profile.context.summary)}${citations(profile.context.sources)}</p>${byCategory(
    'fact',
  )
    .map((item) => renderItem(item, citations))
    .join('')}`,
)}
${section('church', church, 'prayer-only')}
${section(
  'current',
  recentNote +
    byCategory('current')
      .map((item) => renderItem(item, citations))
      .join(''),
)}
${section(
  'concerns',
  byCategory('society', 'freedom')
    .map((item) => renderItem(item, citations))
    .join('') || '<p class="empty-state">No additional concerns are listed beyond the developments above.</p>',
)}
${section('focus', `<ul class="focus-list">${focuses}</ul>`, 'prayer-only')}
${section(
  'sources',
  `<p>Developments are labelled recent only within ${model.RECENT_WINDOW_DAYS} days of today; older items stay as dated background.</p><ol class="source-list">${sourceList}</ol><details class="profile-research"><summary>Supporting notes and claim locators for ${esc(place.name)} <span class="overview-only">(${researchNotes.filter((note) => !note.prayerOnly).length} notes, ${sharedSources.size} sources)</span><span class="prayer-only">(${researchNotes.length} notes, ${usedSources.length} sources)</span></summary><div class="research-details"><h4>Supporting notes</h4>${notesList}<h4>Source claim locators</h4><ol class="source-locators">${sourceLocators}</ol>${focusNote}</div></details>`,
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
        rows.push(
          `<tr><th scope="row"><a href="#${esc(place.id)}" data-place-link="${esc(place.id)}">${esc(place.name)}</a></th>${cells.join('')}</tr>`,
        );
      }
    return `<div class="table-scroll"><table class="coverage"><caption>Spiritual-statistics coverage by profile. “—” means no measure of that category was recorded; “Unavailable” means it was researched and not established.</caption><thead><tr><th scope="col">Place</th>${categories
      .map((c) => `<th scope="col">${esc(model.measureLabel(c))}</th>`)
      .join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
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

  function renderContent(data) {
    const ctx = index(data);
    const directory = data.places.countries
      .map((country) => {
        const city = ctx.cities.get(country.cityId);
        return `<li class="directory-country"><a href="#${esc(country.id)}" data-place-link="${esc(country.id)}">${esc(country.name)}</a> <a class="city-link" href="#${esc(city.id)}" data-place-link="${esc(city.id)}">${esc(city.name)}</a></li>`;
      })
      .join('');
    const selection = data.places.selection;
    const roster = data.places.countries
      .map((c) => {
        const city = ctx.cities.get(c.cityId);
        return `<tr><td>${c.rank}</td><th scope="row">${esc(c.unName)}</th><td>${esc(model.formatPeople(c.population2025))}</td><td>${esc(city.unName)} (${esc(model.formatPeople(city.population2025))})</td><td>${esc(city.runnerUp.unName)} (${esc(model.formatPeople(city.runnerUp.population2025))})</td></tr>`;
      })
      .join('');
    const coverageNotes = data.batches.map((batch) => `<li>${esc(batch.coverage)}</li>`).join('');
    const methods = `<p>Each briefing shows its own research and review dates and cites the sources beside each claim. Summaries are original; they are not copied reporting.</p>
<details><summary>How places were chosen</summary><p>${esc(selection.countryRule)}</p><p>${esc(selection.cityRule)} The next country, ${esc(selection.next.unName)}, had ${esc(model.formatPeople(selection.next.population2025))} people. Exceptions: ${selection.exceptions.length ? selection.exceptions.map(esc).join('; ') : 'none'}.</p><ul>${selection.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
<div class="table-scroll"><table><caption>Roster (UN names, mid-2025)</caption><thead><tr><th scope="col">Rank</th><th scope="col">Country</th><th scope="col">Population</th><th scope="col">Largest city</th><th scope="col">Next-largest city</th></tr></thead><tbody>${roster}</tbody></table></div>
<p>${selection.sources.map((s) => `<a href="${esc(s.url)}">${esc(s.title)}</a>`).join(' · ')}</p></details>
<details class="prayer-only"><summary>Spiritual statistics: definitions and coverage</summary><p>Christian, Protestant, evangelical, Pentecostal or charismatic, and born-again figures are kept separate and use each publisher’s definition, denominator, geography and year. Survey shares of adults are never applied to whole populations, and national figures are never applied to cities; city pages show them only as country context. “Unavailable” means the figure was researched but not established; it does not mean zero.</p>${coverageTable(data, ctx)}<ul>${coverageNotes}</ul></details>`;
    return {
      directory,
      methods,
      fragments: indexFragments(ctx),
      profile: (place, type, today = model.todayISO()) => renderProfile(place, type, ctx, today),
    };
  }

  function renderPage(shell, controlModule) {
    return `<!doctype html>
<html lang="en"><head>${shell.head({
      title: 'Prayer globe · Main Branch',
      description:
        'Explore the 80 most populous countries and areas and their largest cities in World overview or Christian prayer mode.',
      canonical: `https://${shell.domain}/prayer-globe/`,
    })}
<meta name="referrer" content="no-referrer">
<link rel="stylesheet" href="globe.css">
<script defer src="../shared/page-info.js"></script>
<script defer src="../shared/backend-config.js"></script><script defer src="../shared/content-client.js"></script><script defer src="../shared/html-escape.js"></script><script defer src="../shared/search-normalize.js"></script><script defer src="model.js"></script><script defer src="render.js"></script><script defer src="controller.js" data-src="${esc(controlModule)}"></script>
</head><body class="globe-enhanced has-globe" data-mode="prayer">${shell.header({
      pageName: 'Prayer globe',
      pageNameHtml: '<span class="prayer-only">Prayer globe</span><span class="overview-only">World globe</span>',
      skipTarget: 'main',
      skipLabel: 'Skip to globe briefings',
      toolbarLabel: 'Globe controls',
      toolbar: `<div class="toolbar-group globe-toolbar" id="globe-toolbar" hidden>
<div class="segmented mode-toggle" role="group" aria-label="Briefing mode"><button type="button" data-mode-choice="overview" aria-pressed="false">World overview</button><button type="button" data-mode-choice="prayer" aria-pressed="true">Christian prayer</button></div>
<div class="search-box"><label for="place-search" class="visually-hidden">Search countries and cities</label><input id="place-search" type="search" placeholder="Search countries and cities" autocomplete="off" aria-describedby="search-status"></div>
</div>
<div class="toolbar-end">${shell.infoLink('#about', { modal: true })}</div>`,
    })}
<main id="main" tabindex="-1">
<p id="globe-load-status" class="visually-hidden" role="status"></p>
<p id="globe-renderer-error" role="alert"></p>
<button type="button" id="globe-retry" hidden>Retry</button>
<noscript><p>JavaScript is required to load the globe, its place list, and briefings.</p></noscript>
<p id="globe-status" class="visually-hidden" role="status"></p>
<div class="globe-layout">
<section class="globe-stage" id="globe" aria-label="Interactive globe">
<div class="globe-loading" id="globe-loading" aria-hidden="true"><div class="globe-loading-sphere"></div></div>
<div class="globe-viewport" id="globe-mount" data-canvas-id="globe-canvas" data-canvas-label="Interactive globe. Drag or use arrow keys to rotate, plus and minus to zoom, Enter to open the place at the centre. Use search or the place list for every briefing."></div>
<div class="globe-tooltip" id="globe-tooltip" hidden></div>
<div class="globe-controls" role="group" aria-label="Globe controls" hidden>
<button type="button" id="spin-toggle" class="icon-button" aria-pressed="false" aria-label="Automatic rotation" title="Automatic rotation">${ICONS.play}</button>
<button type="button" id="zoom-in" class="icon-button" aria-label="Zoom in" title="Zoom in">${ICONS.plus}</button>
<button type="button" id="zoom-out" class="icon-button" aria-label="Zoom out" title="Zoom out">${ICONS.minus}</button>
<button type="button" id="reset-view" class="icon-button" aria-label="Reset view" title="Reset view">${ICONS.reset}</button>
<button type="button" id="show-list" class="icon-button" aria-label="All places" title="All places">${ICONS.list}</button>
</div>
<a class="globe-credit" href="#about">UN WUP 2025 &middot; Natural Earth</a>
</section>
<div class="briefing-panel" id="briefing">
<nav id="directory" class="directory" aria-labelledby="directory-title" hidden><h2 id="directory-title">All places</h2><p id="search-status" class="search-status" role="status"></p><ol class="place-list" id="place-list"></ol></nav>
<div class="briefing-sheet-header" id="briefing-sheet-header" hidden><button type="button" class="briefing-sheet-toggle" id="briefing-sheet-toggle" aria-expanded="true" aria-controls="profiles">More globe</button>
<button type="button" class="close-briefing icon-button" id="close-briefing" aria-label="Close briefing and show all places" title="All places" hidden>${ICONS.close}</button></div>
<div id="profiles" class="profiles"></div>
</div>
</div>
</main>
<section id="about" class="about" aria-labelledby="about-heading"><h2 id="about-heading">Sources and methods</h2>
<p>Sourced briefings on the 80 most populous countries and areas and their largest cities.<span class="prayer-only"> Christian prayer mode adds church context and prayer focuses.</span></p>
<p id="globe-help"><span class="swatch covered"></span>Briefing <span class="swatch city"></span>City briefing <span class="swatch none"></span>No briefing yet. Zoom in to see city names.</p>
<p>Places: United Nations, <a href="https://population.un.org/wup/">World Urbanization Prospects 2025</a> (CC BY 3.0 IGO), consistent with World Population Prospects 2024. Boundaries: <a href="https://www.naturalearthdata.com/">Natural Earth</a> 1:110m Admin 0 v5.1.2, public domain. Boundaries are for navigation, not a statement on disputed borders.</p>
<div id="globe-methods"></div>
<details><summary>Freshness and review</summary><p>Each development shows its event or report date. It is labelled recent only within ${model.RECENT_WINDOW_DAYS} days of today and then becomes dated background. Research dates never change when the site is rebuilt. A briefing older than ${model.REVIEW_DUE_DAYS} days since review is marked as due for review.</p></details>
<details><summary>Reuse and limits</summary><p>No Operation World or Joshua Project content is used. Sources are cited for verification; citation does not imply their endorsement. World overview hides the Christian layer of church statistics and suggested focuses. The mode is part of the address so you can link directly to it.</p><p>Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here. The opinions expressed herein, including any implications for policy, are those of the author and not of Pew Research Center.</p></details>
<p><a href="../#explore">All Main Branch explorations</a></p>
</section>
</body></html>
`;
  }

  return { index, renderContent, renderPage };
});
