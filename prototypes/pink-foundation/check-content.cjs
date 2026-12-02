'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const content = require('./foundation-content.js');
const geography = require('./bulgaria-geography.js');
const coverage = require('./content-coverage.json');
const known = new Set([...Object.keys(content.pages), ...content.news.map((item) => item.id)]);
const sourceCacheIndex = process.argv.indexOf('--source-cache');
const cache = sourceCacheIndex === -1 ? null : path.resolve(process.argv[sourceCacheIndex + 1]);
const text = (value) => JSON.stringify(value);
const expectedClubs = [
  'cooking',
  'innovaid',
  'english',
  'ceramics',
  'dance',
  'jewelry',
  'drawing',
  'crafts',
  'carpentry',
  'ping-pong',
  'tutoring',
  'home-skills',
];

function inRing([longitude, latitude], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > latitude !== yj > latitude && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const bulgaria = geography.features.find((feature) => feature.properties.code === 'BGR').geometry;
const polygons = bulgaria.type === 'Polygon' ? [bulgaria.coordinates] : bulgaria.coordinates;
assert.deepEqual(
  content.communities.map((place) => place.name),
  ['Tran', 'Peshtera', 'Breznik', 'Sofia'],
  'Only the four requested About locations are mapped',
);
for (const place of content.communities) {
  assert(
    place.coordinates.length === 2 && place.coordinates.every(Number.isFinite),
    `Valid geographic pair for ${place.name}`,
  );
  assert(
    polygons.some(
      ([outer, ...holes]) => inRing(place.coordinates, outer) && !holes.some((ring) => inRing(place.coordinates, ring)),
    ),
    `${place.name} plots inside Bulgaria, not with reversed or invented coordinates`,
  );
  assert.equal(new URL(place.coordinateSource).hostname, 'en.wikipedia.org', `Coordinate provenance for ${place.name}`);
  assert(known.has(place.reading.split('/')[0]), `Map has a real reading destination for ${place.name}`);
}

assert.deepEqual(
  content.clubs.map((item) => item.id),
  expectedClubs,
  'Every published catalog entry is represented',
);
for (const kind of ['page', 'post']) {
  const rows = coverage.records.filter((item) => item.kind === kind);
  assert.equal(new Set(rows.map((item) => item.id)).size, rows.length, `No duplicate ${kind} audit rows`);
  assert.deepEqual(
    rows.map((item) => item.id).sort((a, b) => a - b),
    [...coverage.inventory[`${kind}s`]].sort((a, b) => a - b),
    `Every inventoried ${kind} has an explicit disposition`,
  );
  if (cache) {
    const live = JSON.parse(fs.readFileSync(path.join(cache, `${kind}s.json`), 'utf8'));
    assert.deepEqual(
      rows.map((item) => [item.id, item.source]).sort((a, b) => a[0] - b[0]),
      live.map((item) => [item.id, item.link]).sort((a, b) => a[0] - b[0]),
      `Coverage matches the fetched public ${kind} inventory, not just its count`,
    );
  }
}
for (const record of coverage.records) {
  assert(record.sections.length > 0, 'Audit rows identify passage-level sections or the actual template material');
  for (const id of record.destinations)
    assert(id === 'home' || known.has(id), `Real destination for ${record.source}: ${id}`);
  assert(
    record.status === 'excluded-template' || record.destinations.length > 0,
    `Non-template source has a destination: ${record.source}`,
  );
}
const substantivePosts = coverage.records.filter((item) => item.kind === 'post' && item.status === 'represented');
assert.deepEqual(
  content.news.map((item) => item.source).sort(),
  substantivePosts.map((item) => item.source).sort(),
  'The archive includes every substantive article, not the default WordPress post',
);
for (const [id, item] of [...Object.entries(content.pages), ...content.news.map((item) => [item.id, item])]) {
  assert(new URL(item.source).hostname === 'pink.foundation', `Original source for ${id}`);
  assert(!/\b(?:lorem ipsum|XYZ Doohickey|sample activity)\b/i.test(text(item)), `No template filler in ${id}`);
  for (const key of item.related || []) assert(known.has(key), `Valid related destination ${key}`);
  for (const section of item.sections) {
    assert(section.id && section.title && section.paragraphs.length, `Substantive section in ${id}`);
    for (const link of section.links || []) {
      if (link.page) assert(known.has(link.page), `Valid reading link ${link.page}`);
      else assert.equal(new URL(link.url).protocol, 'https:', 'External reading links use HTTPS');
    }
  }
  const beginnings = content.pages.about.sections.find((section) => section.id === 'beginnings');
  const founder = content.pages.about.sections.find((section) => section.id === 'founder');
  assert.match(founder.title, /Bob Faber/, 'The founder is named where his account is introduced');
  assert.match(founder.paragraphs[0], /^I\b/, 'Bob’s personal account keeps its first-person voice');
  assert.match(
    beginnings.paragraphs.join(' '),
    /\b2010, we\b/,
    'The founding story preserves the organization’s agency',
  );
  assert.doesNotMatch(
    beginnings.paragraphs.join(' '),
    /\bfounders\b/i,
    'Do not invent plural founders for the source’s “we”',
  );
  const publicNarrative = [
    ...[...Object.values(content.pages), ...content.news].flatMap((item) => [
      item.intro,
      ...item.sections.flatMap((section) => section.paragraphs),
    ]),
    ...content.clubs.map((item) => item.copy),
    ...content.photos.map((item) => item.caption),
    ...content.documents.map((item) => item.description),
  ].join(' ');
  assert.doesNotMatch(
    publicNarrative,
    /the (?:source page|original site|founder’s account)|Pink’s published account|(?:the (?:article|story|account|release)|Cates) (?:describes|recounts|follows|connects|presents)|the account’s central lesson|public image library|image accompanying|from the original homepage/iu,
    'Public copy speaks directly instead of reporting on its source',
  );
  for (const item of content.news.filter((item) => item.kind === 'story')) {
    assert.match(
      item.sections.flatMap((section) => section.paragraphs).join(' '),
      /\b(?:we|our|us)\b/i,
      `Preserve first-person narration in ${item.id}`,
    );
    assert(item.author, `Keep the named author of ${item.id}`);
  }
}
for (const item of content.clubs) assert(known.has(item.related), `Club ${item.id} leads to real related content`);
for (const term of [
  '2010',
  'Tran',
  'Breznik',
  'Peshtera',
  'Sofia',
  'Aba',
  'Abia State',
  'five',
  'Pink House',
  'beds',
  'mattresses',
]) {
  assert(text(content.pages.about).includes(term), `Founding/location coverage: ${term}`);
}
for (const term of ['puberty', 'abuse', 'Mama’s Little Helper'])
  assert(text(content.pages['health-hygiene']).includes(term), `Health coverage: ${term}`);
for (const term of [
  'good standing',
  'arithmetic',
  'Pink Story Hour',
  'Jewelry Making for Fun and Profit',
  'Young Carpenters',
])
  assert(text(content.pages.education).includes(term), `Education coverage: ${term}`);
assert.match(
  content.pages['community-service'].info.join(' '),
  /repeats.*Socialization/,
  'Keep supporting source detail in Info, without manufacturing a curriculum',
);
assert.equal(content.pages.clubs.notice, undefined, 'No catalog schedule/count warning');
assert(
  !/not a live schedule|only 12 catalog entries/.test(text(content.pages.clubs)),
  'Remove the specifically rejected catalog disclaimer',
);
const seeds = content.news.find((item) => item.id === 'seeds-of-hope');
assert.match(seeds.notice, /Archive.*Fundraising goals/, 'Historical targets retain a visible archive/goal label');
assert.match(
  text(seeds.sections),
  /with a goal to double/,
  'Keep fundraising ambitions framed as goals, not achieved results',
);
assert.match(
  text(seeds.info),
  /does not establish that either goal was reached/,
  'Retain the source limitation under Info',
);
assert.match(text(seeds.sections), /tenfold by 2026/, 'Preserve the actual goal with its reference period');
const games = content.news.find((item) => item.id === 'breznik-games');
assert.match(
  games.notice,
  /Archive.*17–22 June 2024/,
  'Historical games keep a concise date, not an upcoming-event label',
);
const tran = content.news.find((item) => item.id === 'tran-partnership');
for (const term of ['three-year', 'Ani Stanimirova', 'renovation', 'COVID-19'])
  assert(text(tran).includes(term), `Tran agreement coverage: ${term}`);
for (const id of ['contact', 'media-contact-list', 'brand-kit', 'media-resources'])
  assert(content.pages[id].info.length, `Supporting source detail retained in Info for ${id}`);
assert.equal(content.documents.length, 3, 'Brochure plus both original press PDFs');
assert.match(
  content.documents[0].note,
  /not a transcription/,
  'Image-based brochure access is not misrepresented as a full HTML transcription',
);
for (const doc of content.documents)
  assert(new URL(doc.url).pathname.endsWith('.pdf'), 'Download cards lead to actual original PDFs');
const uniqueFiles = new Set();
for (const item of content.photos) {
  assert(!uniqueFiles.has(item.file), `No duplicate gallery file ${item.file}`);
  uniqueFiles.add(item.file);
  const file = path.join(__dirname, item.file);
  const bytes = fs.readFileSync(file);
  assert(
    bytes.length > 1000 && item.width > 0 && item.height > 0 && item.alt.length > 15,
    `Real local photo and descriptive alternative: ${item.id}`,
  );
  assert(item.source || item.credit, `Credit for ${item.id}`);
  if (item.imageSource && cache)
    assert(bytes.equals(fs.readFileSync(path.join(cache, item.file))), `Downloaded bytes retained for ${item.id}`);
}
assert.equal(content.photos.length, 21, 'Complete selected-source collection and both supplied images');
const futures = fs.readFileSync(path.join(__dirname, 'futures.html'), 'utf8');
assert(
  !/data-entry=|sample activity|name="email"/i.test(futures),
  'Bright Futures no longer presents dummy library pieces or a fake newsletter form',
);
for (const script of ['foundation-content.js', 'concepts.js', 'slideshow.js', 'site-content.js'])
  assert(futures.includes(`src="${script}"`), `Homepage loads ${script}`);
assert(
  futures.indexOf('src="foundation-content.js"') < futures.indexOf('src="site-content.js"'),
  'Content loads before its renderer',
);
console.log(
  `Content coverage OK: ${coverage.inventory.pages.length} pages + ${coverage.inventory.posts.length} posts audited; ${content.clubs.length} clubs; ${content.news.length} articles; ${content.documents.length} original PDFs; ${content.photos.length} credited images.`,
);
if (cache)
  console.log(
    'Fetched API URL/id inventory and all 16 added image byte sequences match the checked-in coverage and assets.',
  );
