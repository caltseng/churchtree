'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeRelease } = require('./content-release.cjs');

function fixture() {
  return {
    nodes: [
      {
        id: 'one',
        name: 'Église One',
        aliases: ['One’s Church'],
        key_figures: [{ citations: ['c1'] }],
        profile_citations: { formation: ['c2'] },
      },
      { id: 'jehovahs-witnesses', name: 'Excluded' },
    ],
    edges: [{ id: 'edge', from_id: 'one', to_id: 'one', citations: ['c1'] }],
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
  assert.deepEqual(result.graph.nodes, [{ id: 'one', name: 'Église One' }]);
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
