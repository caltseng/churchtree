const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const model = require('./model.js');
const { containsPlace, featureCentre } = require('./boundaries.cjs');
const { loadData, validate, DEVOTIONAL } = require('./data.cjs');
const { index, renderContent, renderPage } = require('./render.js');
const { esc } = require('../shared/html-escape.js');

const clone = (value) => JSON.parse(JSON.stringify(value));
const data = loadData();
const firstProfile = (copy, id) => copy.batches.flatMap((b) => b.profiles).find((p) => p.placeId === id);

function segmentsIntersect(a, b, c, d) {
  const orient = ([x, y], [u, v], [p, q]) => Math.sign((u - x) * (q - y) - (v - y) * (p - x));
  const overlaps = (axis) =>
    Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])) <=
    Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]));
  return overlaps(0) && overlaps(1) && orient(a, b, c) * orient(a, b, d) <= 0 && orient(c, d, a) * orient(c, d, b) <= 0;
}

test('world-110m rings do not self-intersect', () => {
  const intersections = [];
  for (const { id, polygons } of data.world.features) {
    for (const [polygonIndex, polygon] of polygons.entries()) {
      for (const [ringIndex, ring] of polygon.entries()) {
        const [x, y] = ring[0];
        const closed = x === ring.at(-1)[0] && y === ring.at(-1)[1];
        const n = ring.length - Number(closed);
        for (let i = 0; i < n; i++) {
          for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue;
            if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[(j + 1) % n])) {
              intersections.push(`${id} polygon ${polygonIndex} ring ${ringIndex}, edges ${i} and ${j}`);
            }
          }
        }
      }
    }
  }
  assert.deepEqual(intersections, []);
});

test('published data is complete and valid', () => {
  assert.deepEqual(validate(data), []);
  const ids = data.batches.flatMap((b) => b.profiles.map((p) => p.placeId)).sort();
  assert.deepEqual(ids, [...data.places.countries, ...data.places.cities].map((p) => p.id).sort());
});

test('roster does not substitute capitals for larger cities', () => {
  const { cities } = data.places;
  assert.equal(cities.find((c) => c.countryId === 'turkiye').id, 'istanbul');
  assert.equal(cities.find((c) => c.countryId === 'vietnam').id, 'ho-chi-minh-city');
  assert.equal(cities.find((c) => c.countryId === 'italy').id, 'naples');
  assert.equal(cities.find((c) => c.countryId === 'south-africa').id, 'johannesburg');
  const casablanca = cities.find((c) => c.countryId === 'morocco');
  assert.equal(casablanca.id, 'casablanca');
  assert.equal(casablanca.capital, false);
  assert.equal(cities.find((c) => c.countryId === 'bolivia').id, 'la-paz');
});

test('validator rejects broken roster links, citations and measures', () => {
  const broken = clone(data);
  broken.places.cities[0].countryId = 'china';
  assert(validate(broken).some((e) => e.includes('must belong to exactly one roster country')));

  const missing = clone(data);
  firstProfile(missing, 'india').items[0].sources = [{ sourceId: 'no-such-source', locator: 'x' }];
  assert(validate(missing).some((e) => e.includes('cites unknown source no-such-source')));

  const zero = clone(data);
  const measure =
    firstProfile(zero, 'india').measures.find((m) => m.status === 'unavailable') ||
    firstProfile(zero, 'india').measures[0];
  Object.assign(measure, { status: 'unavailable', value: 0, low: null, high: null, note: 'x' });
  assert(
    validate(zero).some((e) => e.includes('is unavailable but has a value')),
    'missing data is not zero',
  );

  const derived = clone(data);
  Object.assign(firstProfile(derived, 'india').measures[0], {
    status: 'derived',
    derivation: null,
    value: 5,
    low: null,
    high: null,
  });
  assert(validate(derived).some((e) => e.includes('needs its derivation')));

  const percent = clone(data);
  Object.assign(firstProfile(percent, 'india').measures[0], {
    status: 'reported',
    unit: 'percent',
    value: 140,
    low: null,
    high: null,
    year: 2011,
  });
  assert(validate(percent).some((e) => e.includes('percent exceeds 100')));

  const banned = clone(data);
  banned.batches[0].sources[0].url = 'https://operationworld.org/locations/india/';
  assert(validate(banned).some((e) => e.includes('excluded by reuse policy')));

  for (const id of ['india', 'about', 'lagos-title']) {
    const clash = clone(data);
    firstProfile(clash, 'india').items[0].id = id;
    assert(
      validate(clash).some((e) => e.includes('duplicate item id: ' + id)),
      id + ' would duplicate a page id',
    );
  }
});

test('validator rejects duplicate country codes and a missing cutoff population', () => {
  const duplicate = clone(data);
  duplicate.places.countries[1].iso3 = duplicate.places.countries[0].iso3;
  assert(validate(duplicate).some((error) => error.includes('duplicate country ISO3 code')));

  const cutoff = clone(data);
  delete cutoff.places.selection.next.population2025;
  assert(validate(cutoff).some((error) => error.includes('The next country must have a positive population')));
});

test('Bulgaria and Sofia are covered without moving the population cutoff', () => {
  const { directory, methods } = renderContent(data);
  assert.match(directory, /href="#bulgaria"[^>]*>Bulgaria<\/a>.*href="#sofia"[^>]*>Sofia<\/a>/);
  assert.match(methods, /South Sudan was first below the population cutoff/);
  assert.match(methods, /Additional countries: Bulgaria/);
  assert.match(methods, /<td>110<\/td><th scope="row">Bulgaria<\/th>.*Sofia.*Plovdiv/);

  const unlisted = clone(data);
  unlisted.places.selection.exceptions = [];
  assert(validate(unlisted).some((error) => error.includes('bulgaria rank 110 is out of order')));

  const aboveCutoff = clone(data);
  aboveCutoff.places.selection.exceptions.push('tunisia');
  assert(validate(aboveCutoff).some((error) => error.startsWith('tunisia exception must rank below')));
});

test('the renderer still accepts earlier schema-2 payloads without exceptions', () => {
  const earlier = clone(data);
  earlier.places.countries = earlier.places.countries.filter(({ id }) => id !== 'bulgaria');
  earlier.places.cities = earlier.places.cities.filter(({ id }) => id !== 'sofia');
  earlier.batches = earlier.batches.filter(({ file }) => file !== 'briefings/bgr.json');
  delete earlier.places.selection.exceptions;
  assert.match(renderContent(earlier).methods, /South Sudan was first below the population cutoff/);
});

test('validator keeps devotional framing and verses out of shared World overview content', () => {
  const copy = clone(data);
  const shared = firstProfile(copy, 'india').items.find((item) => item.category !== 'church');
  shared.summary = 'Christians ask others to pray for this.';
  assert(validate(copy).some((e) => e.includes('must not use devotional framing')));
  const verse = clone(data);
  firstProfile(verse, 'india').items[0].prayerFocus = 'As John 3:16 says.';
  assert(validate(verse).some((e) => e.includes('Bible verse')));
});

test('Christian-only research dates and source access metadata require explicit scope and safe links', () => {
  const copy = clone(data);
  const profile = firstProfile(copy, 'india');
  profile.christianResearch = { researchedOn: '2026-12-15', note: 'Church items and their prayer priorities only.' };
  const source = copy.batches[0].sources[0];
  source.accessedOn = '2026-12-15';
  source.reuse = { termsUrl: 'https://example.org/terms', basis: 'Original attributed factual summary.' };
  assert.deepEqual(validate(copy), []);
  profile.christianResearch.researchedOn = '2026-02-30';
  assert(validate(copy).some((error) => error.includes('needs a Christian research date')));
  profile.christianResearch.researchedOn = '2020-01-01';
  assert(validate(copy).some((error) => error.includes('Christian research predates')));
  profile.christianResearch.note = '';
  assert(validate(copy).some((error) => error.includes('Christian research scope note')));
  source.accessedOn = 'yesterday';
  assert(validate(copy).some((error) => error.includes('invalid access date')));
  source.reuse.termsUrl = 'javascript:alert(1)';
  assert(validate(copy).some((error) => error.includes('reuse terms URL and basis')));
});

test('Christian refresh scope and source access render without advancing whole-profile dates', () => {
  const copy = clone(data);
  const profile = firstProfile(copy, 'india');
  const reviewedOn = profile.reviewedOn;
  const researchedOn = copy.batches.find((batch) => batch.profiles.includes(profile)).researchedOn;
  profile.christianResearch = { researchedOn: '2026-12-15', note: 'Church items only; not a new census <estimate>.' };
  const ref = profile.items.find((item) => item.category === 'church').sources[0];
  const source = copy.batches.flatMap((batch) => batch.sources).find((row) => row.id === ref.sourceId);
  source.published = null;
  source.accessedOn = '2026-12-15';
  source.reuse = { termsUrl: 'https://example.org/terms', basis: 'Original summary, not reproduced text.' };
  const article = renderContent(copy).profile(
    copy.places.countries.find(({ id }) => id === 'india'),
    'country',
    reviewedOn,
  );
  const church = article.match(/<section class="profile-section prayer-only"[\s\S]*?<\/section>/)[0];
  assert.match(church, /not a new census &lt;estimate&gt;/);
  assert.equal((article.match(/class="profile-dates"/g) || []).length, 1);
  assert.match(article, /Updated <time datetime="2026-12-15">15 Dec 2026<\/time><\/p>/);
  assert.doesNotMatch(article, /Church context checked|Researched |Last reviewed|Research date:|review due/);
  assert.equal(profile.reviewedOn, reviewedOn);
  assert.equal(copy.batches.find((batch) => batch.profiles.includes(profile)).researchedOn, researchedOn);
  assert.match(article, /class="profile-research"[\s\S]*Accessed 15 Dec 2026/);
  assert.match(article, /publication date not stated/);
  assert.match(article, /href="https:\/\/example.org\/terms">Reuse terms<\/a>: Original summary/);
  assert.equal(profile.reviewedOn, reviewedOn);
});

test('recent-reporting status must match the dated items', () => {
  const copy = clone(data);
  const profile = firstProfile(copy, 'india');
  profile.recent = { status: 'found', note: '' };
  for (const item of profile.items) if (item.category === 'current') item.eventDate = '2020-01-01';
  assert(validate(copy).some((e) => e.includes('declares recent reporting')));
  profile.recent = { status: 'none-found', note: '' };
  assert(validate(copy).some((e) => e.includes('explain the absence')));
});

test('freshness labels expire after the declared window', () => {
  assert.equal(model.freshness('2026-11-20', '2026-12-10').state, 'recent');
  assert.equal(model.freshness('2026-09-11', '2026-12-10').state, 'recent');
  assert.equal(model.freshness('2026-09-10', '2026-12-10').state, 'background');
  assert.match(model.freshness('2026-09-10', '2026-12-10').label, /Earlier development/);
  assert.equal(model.freshness('2026-11-20', '2027-03-01').state, 'background');
  assert.equal(model.freshness('not-a-date', '2026-12-10').state, 'undated');
});

test('briefing freshness uses the latest date without resetting the review deadline', () => {
  const profile = { researchedOn: '2026-12-09', reviewedOn: '2026-12-10' };
  assert.deepEqual(model.briefingFreshness(profile, '2027-06-08'), {
    updatedOn: '2026-12-10',
    reviewDue: false,
  });
  assert.deepEqual(
    model.briefingFreshness({ ...profile, christianResearch: { researchedOn: '2027-06-09' } }, '2027-06-09'),
    { updatedOn: '2027-06-09', reviewDue: true },
  );
});

test('measures format ranges, estimates and unavailable values distinctly', () => {
  assert.equal(model.formatMeasure({ status: 'reported', unit: 'percent', value: 2.3 }), '2.3%');
  assert.equal(
    model.formatMeasure({ status: 'reported', unit: 'percent', value: null, low: 4.8, high: 10 }),
    '4.8%–10%',
  );
  assert.equal(model.formatMeasure({ status: 'derived', unit: 'people', value: 435621 }), 'Estimate: 436,000');
  assert.equal(
    model.formatMeasure({ status: 'reported', unit: 'people', value: null, low: 200000, high: null }),
    'More than 200,000',
  );
  assert.equal(
    model.formatMeasure({ status: 'reported', unit: 'percent', value: null, low: null, high: 0.5 }),
    'Less than 0.5%',
  );
  assert.equal(model.formatMeasure({ status: 'unavailable', unit: 'percent', value: null }), 'Unavailable');
});

test('search covers countries, cities and accent-insensitive aliases', () => {
  const places = [
    ...data.places.countries.map((c) => ({ ...c })),
    ...data.places.cities.map((c) => ({
      ...c,
      countryName: data.places.countries.find((x) => x.id === c.countryId).name,
    })),
  ];
  assert.equal(model.search(places, 'saigon')[0], 'ho-chi-minh-city');
  assert.equal(model.search(places, 'sao paulo')[0], 'sao-paulo');
  assert.equal(model.search(places, 'Turkey')[0], 'turkiye');
  assert.equal(model.search(places, 'istanbul')[0], 'istanbul');
  assert.equal(model.search(places, '\u0131stanbul')[0], 'istanbul');
  assert.deepEqual(model.search([{ id: 'ci', name: 'C\u00f4te d\u2019Ivoire' }], 'cote divoire'), ['ci']);
  for (const query of ["Sana'a", 'sanaa', 'sana a', 'sana-a']) {
    assert.equal(model.search(places, query)[0], 'sanaa');
  }
  assert.equal(model.search(places, 'people s republic of china')[0], 'china');
  assert.equal(model.search(places, 'DRC')[0], 'dr-congo');
  assert.equal(model.search(places, 'cdmx')[0], 'mexico-city');
  assert.equal(model.search(places, 'Rangoon')[0], 'yangon');
  assert.equal(model.search(places, 'Kiev')[0], 'kyiv');
  assert.equal(model.search(places, 'Napoli')[0], 'naples');
  assert.equal(model.search(places, 'Jozi')[0], 'johannesburg');
  assert.equal(model.search(places, 'cote divoire')[0], 'cote-divoire');
  assert.equal(model.search(places, 'Toshkent')[0], 'tashkent');
  assert.deepEqual(model.search(places, 'zzzz'), []);
  assert.deepEqual(
    model.search(places, ''),
    places.map(({ id }) => id),
  );
});

test('URL state keeps mode and place for direct links and history', () => {
  assert.deepEqual(model.parseState('?mode=overview', '#lagos'), { mode: 'overview', place: 'lagos' });
  assert.deepEqual(model.parseState('?mode=other', ''), { mode: null, place: null });
  assert.equal(model.stateURL('/prayer-globe/', '', 'overview', 'nigeria'), '/prayer-globe/?mode=overview#nigeria');
  assert.equal(model.stateURL('/prayer-globe/', '?mode=overview', 'prayer', 'lagos'), '/prayer-globe/#lagos');
});

test('country boundaries validate locations and supply camera destinations', () => {
  const egypt = data.world.features.find(({ id }) => id === 'EGY');
  assert(containsPlace(egypt, 30, 26));
  assert(!containsPlace(egypt, 30, 38));
  const [cx, cy] = featureCentre(egypt);
  assert(cx > 25 && cx < 35 && cy > 22 && cy < 32);
  const southAfrica = data.world.features.find(({ id }) => id === 'ZAF');
  assert(!containsPlace(southAfrica, 28.2, -29.6), 'Lesotho is excluded from the country boundary');
});

test('rendered release briefings keep prayer content in the prayer-only layer', () => {
  const bundle = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../.tmp/content/prayer-globe.json'), 'utf8'));
  const { profile: renderProfile, fragments } = renderContent(bundle);
  const { sources, profiles, cities } = index(bundle);
  const html = bundle.places.countries
    .flatMap((country) => [renderProfile(country, 'country'), renderProfile(cities.get(country.cityId), 'city')])
    .join('\n');
  assert.equal((html.match(/<article class="profile"/g) || []).length, profiles.size);
  const renderedFragments = new Map();
  // Remove the prayer-only layer and check the World overview text for devotional words.
  const overview = html
    .replace(/<section class="profile-section prayer-only"[\s\S]*?<\/section>/g, '')
    .replace(/<(span|details) class="prayer-only"[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, ' ');
  const visibleOverview = overview.replace(/Prayer globe|prayer-globe|Christian prayer/g, '');
  assert(
    !DEVOTIONAL.test(visibleOverview),
    'World overview text has no devotional framing: ' + (visibleOverview.match(/.{60}\bpray\w*.{60}/i) || [''])[0],
  );
  for (const country of data.places.countries) {
    const article = html.match(new RegExp(`<article class="profile" id="${country.id}"[\\s\\S]*?</article>`))[0];
    assert(article.includes(`href="#${country.cityId}"`), country.id + ' links to its city');
    assert.match(article, /class="profile-research"/, country.id + ' has bottom research details');
    assert.match(article, /class="citation-marker source-note-link"/, country.id + ' links claims to source details');
    assert.match(article, /Source claim locators/, country.id + ' retains source-to-claim locators');
    assert.doesNotMatch(article, /class="locator"/, country.id + ' does not interrupt claims with full locators');
    const city = html.match(new RegExp(`<article class="profile" id="${country.cityId}"[\\s\\S]*?</article>`))[0];
    assert.match(city, /class="profile-research"/, country.cityId + ' has bottom research details');
    assert.match(city, /Source claim locators/, country.cityId + ' retains source-to-claim locators');
    for (const [profile, id] of [
      [article, country.id],
      [city, country.cityId],
    ]) {
      for (const [, fragment] of profile.matchAll(/ id="([^"]+)"/g))
        if (fragment !== id) renderedFragments.set(fragment, id);
      const focuses = profile.match(/<ul class="focus-list">([\s\S]*?)<\/ul>/)[1];
      const focusItems = Array.from(focuses.matchAll(/<li>([\s\S]*?)<\/li>/g), (match) => match[1]);
      const items = profiles.get(id).items;
      assert.equal(focusItems.length, items.length, id + ' renders every prayer priority');
      for (const [index, item] of items.entries()) {
        const focus = focusItems[index];
        assert(
          focus.startsWith(`${esc(item.prayerFocus)} <a class="focus-context"`),
          item.id + ' puts the request before context and reference links',
        );
        assert(
          focus.includes(`href="#${esc(item.id)}" aria-label="Context: ${esc(item.title)}"`),
          item.id + ' retains an accessible link to its supporting context',
        );
        for (const { sourceId } of item.sources)
          assert(
            focus.includes(`href="#source_detail_${id}_${sourceId}"`),
            item.id + ' cites its source after the request',
          );
      }
      const entries = Array.from(profile.matchAll(/<a id="(source_detail_[^"]+)" href="([^"]+)">([^<]+)<\/a>/g));
      const markers = Array.from(
        profile.matchAll(
          /<a class="citation-marker source-note-link" href="#([^"]+)" aria-label="Source (\d+): ([^"]+)">\[\2\]<\/a>/g,
        ),
      );
      const citationCount = [...profile.matchAll(/class="citation-marker source-note-link"/g)].length;
      assert.doesNotMatch(profile, />\s*Sources?:\s*<|class="cite"/);
      assert.equal(markers.length, citationCount, id + ' labels every citation with its exact fragment target');
      for (const [, target, number, name] of markers) {
        const source = sources.get(target.slice(`source_detail_${id}_`.length));
        assert(source, target + ' names a known source');
        assert.equal(name, esc(source.publisher));
        const isPew = /^(?:www\.)?pewresearch\.org$/.test(new URL(source.url).hostname);
        const entry = entries[Number(number) - 1];
        assert.deepEqual(entry?.slice(1), [target, esc(source.url), esc(isPew ? source.url : source.title)]);
        if (isPew) {
          const prefix = profile.slice(profile.lastIndexOf('<li', entry.index), entry.index);
          assert(
            prefix.includes(`&ldquo;${esc(source.title)}.&rdquo; Pew Research Center, Washington, D.C.`),
            target + ' uses the full Pew citation format',
          );
          assert.match(prefix, /\([^)]+\) $/, target + ' includes the Pew publication date');
        }
      }
      assert.match(
        profile,
        /Statistics use publisher-defined categories/,
        id + ' keeps the compact qualification near figures',
      );
      assert.match(
        profile,
        /Category definitions:[\s\S]*not judgments of anyone’s faith/,
        id + ' moves the full disclaimer to research notes',
      );
      assert(profile.indexOf('Research notes and sources') < profile.indexOf('not judgments of anyone’s faith'));
    }
  }
  assert.match(html, /CC-BY-SA IGO 3\.0/, 'UNESCO reuse terms remain available in source details');
  assert.match(html, /https:\/\/creativecommons\.org\/licenses\/by-sa\/3\.0\/igo\//);
  assert.match(html, /https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/">CC BY 4\.0<\/a>/);
  assert.match(html, /https:\/\/www\.data\.gouv\.fr\/pages\/legal\/licences\/etalab-2-0">Licence Ouverte/);
  assert.deepEqual(fragments, renderedFragments, 'Every nested briefing fragment resolves to its rendered article');
});

test('the initial page includes the Pew data-use disclaimer before briefings load', () => {
  const shell = { domain: 'example.test', head: () => '', header: () => '', infoLink: () => '' };
  const html = renderPage(shell, 'graphiti');
  assert.match(
    html,
    /<summary>Reuse and limits<\/summary>[^]*?<p>Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here\. The opinions expressed herein, including any implications for policy, are those of the author and not of Pew Research Center\.<\/p><\/details>/,
  );
});
