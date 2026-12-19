'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { quarantined } = require('./browser-quarantine.cjs');
const { cases } = require('./browser-quarantine.json');

const id = 'fixture-quarantined-check';

function setMode(t, mode) {
  cases[id] = { investigation: 'Investigate fixture-quarantined-check' };
  t.after(() => delete cases[id]);
  const previous = process.env.CHURCHTREE_TEST_QUARANTINE;
  process.env.CHURCHTREE_TEST_QUARANTINE = mode;
  t.after(() => {
    if (previous === undefined) delete process.env.CHURCHTREE_TEST_QUARANTINE;
    else process.env.CHURCHTREE_TEST_QUARANTINE = previous;
  });
}

test('required CI skips only a registered scenario and signals its caller to use independent setup', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const check = t.mock.fn(() => assert.fail('the quarantined callback ran'));
  setMode(t, 'skip');
  assert.equal(await quarantined(id, check), false);
  assert.equal(check.mock.callCount(), 0);
  assert(log.mock.calls[0].arguments[0].startsWith(`[quarantine] SKIP ${id}: Investigate`));
  await assert.rejects(quarantined('misspelled-case', check), /Unregistered browser quarantine/);
});

test('advisory mode reports a pass only after the original check succeeds', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  setMode(t, 'report');
  const failure = new Error('original assertion failed');
  await assert.rejects(
    quarantined(id, async () => {
      throw failure;
    }),
    (error) => error === failure,
  );
  assert.equal(log.mock.callCount(), 0);
  assert.equal(await quarantined(id, async () => {}), true);
  assert.equal(log.mock.calls[0].arguments[0], `[quarantine] PASS ${id}`);
});
