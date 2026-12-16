const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '');
const { bodies, relationships, periods } = JSON.parse(read('history/denominations/presentation.json'));
const context = { window: {} };
for (const file of ['.tmp/content/validation-data.js', 'app/church-history/graph-groups.js']) {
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
    assert.ok(Object.keys(body).length && Object.keys(body).every((key) => ['shortLabel', 'role'].includes(key)));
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
  for (const [id, qualifier] of [
    ['methodist-movement-to-holiness-movement-1850', { approximate: true }],
    ['holiness-movement-to-pentecostalism-1900', { approximate: true }],
    ['disciples-to-independent-1926', { endYear: 1971 }],
    ['ag-to-foursquare-1923', { dateBasis: 'target-start', unverified: true }],
    ['nbcusa-to-cogic-1896', { unverified: true }],
    ['alc-to-elca-1987', { year: 1988 }],
    ['pentecostalism-to-cogic-1897', { year: 1907 }],
  ]) {
    const edge = liveEdges.get(id);
    assert.equal(edge.year, edges.get(id).year, id);
    assert.equal(edge.from_id, edges.get(id).from_id, id);
    assert.equal(edge.to_id, edges.get(id).to_id, id);
    for (const [key, value] of Object.entries(qualifier))
      assert.equal(key === 'year' ? edge[key] : graph.presentation.relationships[id][key], value, `${id}: ${key}`);
    assert.equal(graph.presentation.relationships[id].phrase, relationships[id].phrase);
    assert.ok(released.edges[id].record.citations.length);
    assert.ok(!Object.hasOwn(edge, 'citations'));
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

test('published events keep their recorded years, use everyday names and credit their sources', () => {
  const { eventLabels } = JSON.parse(read('history/denominations/presentation.json'));
  const recorded = index(data.events);
  for (const id of Object.keys(eventLabels)) assert.ok(recorded.has(id), `Unknown event label override: ${id}`);
  const published = { window: {} };
  vm.runInNewContext(read('dist/data/data.js'), published);
  const { events } = published.window.CHURCHTREE_DATA.presentation;
  assert.equal(events.length, data.events.length, 'Every curated event is published');
  for (const { id, label, year, source, sources: published, nodeIds } of events) {
    const event = recorded.get(id);
    assert.equal(year, event.year, id);
    assert.ok(text(label) && !unexplainedInitialism.test(label), `Unclear event label: ${id}: ${label}`);
    assertSourced(event);
    const expected = [
      ...new Set(event.citations.map((citation) => sources.get(citations.get(citation).source_id))),
    ].map(({ title, url }) => (url ? { title, url } : { title }));
    assert.equal(JSON.stringify(published), JSON.stringify(expected), `Structured sources: ${id}`);
    assert.match(published[0].url, /^https?:\/\//, `Linkable primary source: ${id}`);
    for (const { title } of expected) assert.ok(source.includes(title), `Missing credit: ${id}`);
    for (const node of nodeIds) assert.ok(nodes.has(node), `Unknown event scope ${node} for ${id}`);
  }
});
