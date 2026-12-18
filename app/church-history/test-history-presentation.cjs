const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '');
const { bodies, relationships, periods, eras } = JSON.parse(read('history/denominations/presentation.json'));
const context = { window: {} };
for (const file of [
  '.tmp/content/validation-data.js',
  'app/church-history/graph-groups.js',
  'app/church-history/explorer-details.js',
]) {
  vm.runInNewContext(read(file), context, { filename: file });
}
const { CHURCHTREE_DATA: data, CHURCHTREE_GROUPS: groups } = context.window;
const index = (rows) => new Map(rows.map((row) => [row.id, row]));
const nodes = index(data.nodes);
const edges = index(data.edges);
const citations = index(data.citations);
const sources = index(data.sources);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const unexplainedInitialism = /\b(?!USA\b)(?:[A-Z]{2,}[A-Z0-9&]*|Co[EGS][0-9]?)\b/;

function assertSourced(row) {
  assert.ok(row.citations?.length, `Missing citations: ${row.id}`);
  for (const id of row.citations) {
    assert.ok(sources.has(citations.get(id)?.source_id), `Unresolved source for ${row.id}: ${id}`);
  }
}

test('displayed lifespans distinguish known, active and unknown endings', () => {
  const { lifespan } = context.window.ChurchDetailsHtml({ sources: [], citations: [] });
  assert.equal(lifespan({ start_year: 1814, end_year: 1846 }), '1814–1846');
  assert.equal(lifespan({ start_year: 1935, current_status: 'active' }), '1935–now');
  assert.equal(lifespan({ start_year: 1517 }), '1517–?');
  assert.equal(lifespan({ start_year: 1935, current_status: 'active', aggregate: true }), '1935–?');
});

test('every body has a readable full and compact label; roles reference cited bodies', () => {
  for (const { id, name, short_label: shortLabel } of nodes.values()) {
    assert.ok(text(name), `Missing full name: ${id}`);
    const compact = bodies[id]?.shortLabel ?? shortLabel ?? name;
    assert.ok(text(compact) && !unexplainedInitialism.test(compact), `Unclear compact name for ${id}: ${compact}`);
  }
  assert.ok(
    Object.values(bodies).some((body) => text(body.role)),
    'Missing parallel-body roles',
  );
  for (const [id, body] of Object.entries(bodies)) {
    assert.ok(nodes.has(id), `Unknown body override: ${id}`);
    assert.ok(
      Object.keys(body).length && Object.keys(body).every((key) => ['shortLabel', 'role', 'milestone'].includes(key)),
    );
    if ('milestone' in body) {
      assert.equal(body.milestone, true, `Milestone must be true: ${id}`);
      assert.ok(Number.isInteger(nodes.get(id).start_year), `Milestone needs a recorded start: ${id}`);
    }
    if ('shortLabel' in body) assert.ok(text(body.shortLabel), `Empty shortLabel: ${id}`);
    if ('role' in body) {
      assert.ok(text(body.role), `Empty role: ${id}`);
      assertSourced(nodes.get(id));
    }
  }
});

test('every relationship has a sourced phrase and an explicit year or unknown date', () => {
  assert.deepEqual(Object.keys(relationships).sort(), [...edges.keys()].sort());
  for (const [id, edge] of edges) {
    const { phrase, name, approximate, endYear, dateBasis } = relationships[id];
    assert.ok(
      Object.keys(relationships[id]).every((key) =>
        ['phrase', 'name', 'approximate', 'endYear', 'dateBasis'].includes(key),
      ),
    );
    assert.ok(text(phrase) && !unexplainedInitialism.test(phrase), `Unclear relationship phrase: ${id}`);
    assert.ok(edge.year === null || Number.isInteger(edge.year), `Invalid relationship year: ${id}`);
    assertSourced(edge);
    if (edge.confidence === 'low') {
      assert.match(phrase, /\bunverified\b/, `Unqualified low-confidence relationship: ${id}`);
    }
    if ('name' in relationships[id]) {
      assert.ok(text(name) && !unexplainedInitialism.test(name), `Unclear landmark name: ${id}`);
      assert.ok(Number.isInteger(edge.year) && edge.confidence !== 'low', `Unverified landmark: ${id}`);
    }
    if ('approximate' in relationships[id]) assert.ok(approximate === true && Number.isInteger(edge.year));
    if ('endYear' in relationships[id]) assert.ok(Number.isInteger(endYear) && endYear > edge.year);
    if ('dateBasis' in relationships[id])
      assert.ok(
        dateBasis === 'target-start' && edge.confidence === 'low' && edge.year === nodes.get(edge.to_id).start_year,
      );
  }
  const landmarkFamilies = new Set(
    [...edges.values()]
      .filter(({ id }) => relationships[id].name)
      .flatMap(({ from_id, to_id }) => [nodes.get(from_id).tradition_family, nodes.get(to_id).tradition_family]),
  );
  for (const family of [
    'Adventist',
    'Anglican',
    'Baptist',
    'Holiness',
    'Lutheran',
    'Methodist',
    'Pentecostal',
    'Presbyterian',
    'Reformed',
    'Restorationist',
  ]) {
    assert.ok(landmarkFamilies.has(family), `Missing landmark for ${family}`);
  }
});

test('the published timeline overlay qualifies original records without changing the evidence release', () => {
  const published = { window: {} };
  vm.runInNewContext(read('dist/data/data.js'), published);
  const graph = published.window.CHURCHTREE_DATA;
  const released = JSON.parse(read('.tmp/content/release.json'));
  assert.equal(graph.release, released.release);
  const liveEdges = index(graph.edges);
  const liveRelationships = graph.presentation.relationships;
  assert.deepEqual(Object.keys(liveRelationships).sort(), Object.keys(relationships).sort());
  for (const [id, qualifier] of Object.entries(relationships)) {
    const edge = liveEdges.get(id);
    const original = edges.get(id);
    assert.equal(edge.year, original.year, id);
    assert.equal(edge.from_id, original.from_id, id);
    assert.equal(edge.to_id, original.to_id, id);
    const expected = original.confidence === 'low' ? { ...qualifier, unverified: true } : qualifier;
    assert.deepEqual({ ...liveRelationships[id] }, expected, id);
    assert.ok(released.edges[id].record.citations.length, id);
    assert.ok(!Object.hasOwn(edge, 'citations'), id);
  }
});

test('curated titles resolve to their exact members and periods use cited source boundaries', () => {
  assert.ok(groups.length && periods.length, 'Missing groups or context periods');
  for (const { name, members } of groups) {
    assert.ok(text(name) && members.length > 1, `Invalid curated group: ${name}`);
    assert.equal(new Set(members).size, members.length, `Repeated member in ${name}`);
    for (const id of members) assert.ok(nodes.has(id), `Unknown member ${id} in ${name}`);
  }
  for (const { label, start, end, sourceNodeId } of periods) {
    const node = nodes.get(sourceNodeId);
    assert.ok(text(label) && node, `Missing period label or source: ${sourceNodeId}`);
    assert.ok(Number.isInteger(start) && Number.isInteger(end) && start < end, `Invalid boundaries: ${label}`);
    assert.equal(start, node.start_year, `Start year disagrees with source: ${label}`);
    assert.equal(end, node.end_year, `End year disagrees with source: ${label}`);
    assertSourced(node);
  }
});

test('cited eras partition the visible lanes by recorded start year', () => {
  const published = { window: {} };
  vm.runInNewContext(read('dist/data/data.js'), published);
  const live = published.window.CHURCHTREE_DATA.presentation.eras;
  const excluded = new Set(['church-of-jesus-christ-of-latter-day-saints', 'jehovahs-witnesses']);
  const lanes = Map.groupBy(
    [...nodes.values()].filter(({ id }) => !excluded.has(id)),
    ({ tradition_family }) => tradition_family,
  );
  assert.deepEqual(new Set(eras.map(({ lane }) => lane)), new Set(lanes.keys()));
  for (const [lane, records] of lanes) {
    const partitions = eras.filter((era) => era.lane === lane);
    const years = records.map(({ start_year }) => start_year);
    assert.equal(partitions[0].start, Math.min(...years), lane);
    assert.equal(partitions.at(-1).end, Math.max(...years), lane);
    for (const [i, era] of partitions.entries()) {
      const { title, start, end, members } = era;
      assert.ok(text(title) && title.toLowerCase() !== lane.toLowerCase(), lane);
      assert.ok(Number.isInteger(start) && Number.isInteger(end) && start <= end, title);
      if (i) assert.equal(start, partitions[i - 1].end + 1, title);
      const expected = records.filter(({ start_year }) => start <= start_year && start_year <= end);
      assert.ok(expected.length, title);
      assert.deepEqual([...members].sort(), expected.map(({ id }) => id).sort(), title);
      assertSourced({ ...era, id: title });
      const publishedEra = live[eras.indexOf(era)];
      assert.deepEqual(
        Array.from(publishedEra.citations, ({ id }) => id),
        era.citations,
      );
      for (const id of era.citations) {
        const { locator, source_id } = citations.get(id);
        assert.ok(text(locator), id);
        const publishedSource = publishedEra.sources.find(({ id }) => id === source_id);
        assert.equal(publishedSource.url, sources.get(source_id).url, id);
      }
    }
  }
  const match = context.window.churchClusterEra;
  assert.equal(match(eras, ['english-separatists', 'baptist-movement']).title, 'English Separatist beginnings');
  assert.equal(match(eras, ['english-separatists', 'triennial-convention']), undefined);
  assert.equal(match(eras, ['english-separatists', 'church-of-england']), undefined);
});

test('published events keep their recorded years, use everyday names and credit their sources', () => {
  const { eventLabels } = JSON.parse(read('history/denominations/presentation.json'));
  const recorded = index(data.events);
  for (const id of Object.keys(eventLabels)) assert.ok(recorded.has(id), `Unknown event label override: ${id}`);
  const published = { window: {} };
  vm.runInNewContext(read('dist/data/data.js'), published);
  const { events } = published.window.CHURCHTREE_DATA.presentation;
  assert.equal(events.length, data.events.length, 'Every curated event is published');
  for (const { id, label, year, sources: published, citations: publishedRefs, nodeIds } of events) {
    const event = recorded.get(id);
    assert.equal(year, event.year, id);
    assert.ok(text(label) && !unexplainedInitialism.test(label), `Unclear event label: ${id}: ${label}`);
    assertSourced(event);
    const refs = event.citations.map((citation) => citations.get(citation));
    const expected = [...new Set(refs.map(({ source_id }) => sources.get(source_id)))];
    assert.equal(published.length, expected.length, `One marker per source: ${id}`);
    for (const [i, source] of expected.entries()) {
      for (const field of ['id', 'title', 'url', 'publisher', 'published', 'kind'])
        assert.equal(published[i][field], source[field], `${id}: source ${i + 1} retains ${field}`);
      assert.match(published[i].url, /^https?:\/\//, `${id}: linkable source ${i + 1}`);
    }
    assert.equal(publishedRefs.length, refs.length, `Every citation is retained: ${id}`);
    for (const [i, ref] of refs.entries()) {
      for (const field of ['id', 'source_id', 'locator', 'accessed', 'note'])
        assert.equal(publishedRefs[i][field], ref[field], `${id}: citation ${i + 1} retains ${field}`);
    }
    for (const node of nodeIds) assert.ok(nodes.has(node), `Unknown event scope ${node} for ${id}`);
  }
});
