'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { makeRelease } = require('./content-release.cjs');

function fixture() {
  return {
    nodes: [
      {
        id: 'one',
        name: 'Église One',
        start_year: 1900,
        aliases: ['One’s Church'],
        key_figures: [{ citations: ['c1'] }],
        profile_citations: { formation: ['c2'] },
      },
      { id: 'jehovahs-witnesses', name: 'Excluded', start_year: 1900 },
    ],
    edges: [{ id: 'edge', from_id: 'one', to_id: 'one', citations: ['c1'] }],
    events: [],
    citations: [
      { id: 'c1', source_id: 's1', locator: 'page 1' },
      { id: 'c2', source_id: 's2', locator: 'page 2' },
      { id: 'unused', source_id: 's3' },
    ],
    sources: [{ id: 's1' }, { id: 's2' }, { id: 's3' }],
  };
}

test('release includes nested evidence and only visible search records', () => {
  const result = makeRelease(fixture());
  assert.deepEqual(
    result.nodes.one.citations.map((c) => c.id),
    ['c1', 'c2'],
  );
  assert.deepEqual(
    result.nodes.one.sources.map((s) => s.id),
    ['s1', 's2'],
  );
  assert.deepEqual(Object.keys(result.nodes), ['one']);
  assert.deepEqual(result.graph.nodes, [{ id: 'one', name: 'Église One', start_year: 1900 }]);
  assert.deepEqual(result.graph.edges, [{ id: 'edge', from_id: 'one', to_id: 'one' }]);
  assert.equal(result.search[0].name, 'eglise one');
  assert(result.search[0].terms.includes('ones church'));
  assert.equal(makeRelease(fixture()).release, result.release);
});

test('release rejects unresolved nested evidence', () => {
  const data = fixture();
  data.nodes[0].key_figures[0].citations = ['missing'];
  assert.throws(() => makeRelease(data), /Unknown citation missing/);
});

test('validation and packaging resolve nested context citations', (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'churchtree-citations-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const input = path.join(directory, 'data.js');
  const data = fixture();
  const figure = data.nodes[0].key_figures[0];
  figure.context_citations = ['c3', 'c1'];
  data.citations.push({ id: 'c3', source_id: 's3' });

  function validate() {
    writeFileSync(input, `window.CHURCHTREE_DATA = ${JSON.stringify(data)};`);
    const result = spawnSync(process.execPath, [path.join(__dirname, 'validate-data.cjs'), input], {
      encoding: 'utf8',
    });
    if (result.error) throw result.error;
    return result;
  }

  const valid = validate();
  assert.equal(valid.status, 0, valid.stderr);
  assert.deepEqual(
    makeRelease(data).nodes.one.citations.map((citation) => citation.id),
    ['c1', 'c3', 'c2'],
  );

  figure.context_citations = ['missing-context'];
  const invalid = validate();
  assert.equal(invalid.status, 1, invalid.stderr);
  assert.match(invalid.stderr, /Unresolved citation missing-context in one/);
  assert.throws(() => makeRelease(data), /Unknown citation missing-context in one/);
});
