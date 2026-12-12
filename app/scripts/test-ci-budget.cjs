'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { budgets, checkBudget } = require('./ci-budget.cjs');

test('budget includes its boundary and rejects an overrun only when enforced', () => {
  checkBudget('fire', budgets.fire, true);
  assert.throws(() => checkBudget('fire', budgets.fire + 0.001, true), /exceeded/);
  checkBudget('fire', budgets.fire + 1, false);
  assert.throws(() => checkBudget('missing', 0, true), /Unknown/);
});

test('budget runner preserves command failures instead of reporting a passing duration', () => {
  const result = spawnSync(
    process.execPath,
    [require.resolve('./ci-budget.cjs'), 'core', process.execPath, '-e', 'process.exit(7)'],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 7);
  assert.equal(result.stdout, '');
});
