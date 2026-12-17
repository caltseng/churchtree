'use strict';

const { spawnSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');
const path = require('node:path');
const { cases } = require('./browser-quarantine.json');
const { passLine } = require('./browser-quarantine.cjs');

const repo = path.resolve(__dirname, '../..');
const suites = new Map();
for (const [id, { script }] of Object.entries(cases)) {
  if (!suites.has(script)) suites.set(script, []);
  suites.get(script).push(id);
}

const summary = ['## Advisory browser quarantine', '', '| Check | Result |', '| --- | --- |'];
for (const [script, ids] of suites) {
  const { status, signal, error, stdout, stderr } = spawnSync(process.execPath, [script], {
    cwd: repo,
    env: { ...process.env, CHURCHTREE_TEST_QUARANTINE: 'report' },
    encoding: 'utf8',
  });
  console.log(`\n=== Advisory suite: ${script} ===`);
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  if (error || status !== 0) console.error(`${script}:`, error || `exited with ${signal || status}`);
  const output = new Set(stdout?.split(/\r?\n/));
  for (const id of ids) {
    const passed = status === 0 && !error && output.has(passLine(id));
    const result = passed ? 'Passed' : status === 0 && !error ? 'Not exercised' : 'Failed or interrupted';
    summary.push(`| \`${id}\` | ${result} |`);
    if (!passed) process.exitCode = 1;
  }
}

const report = summary.join('\n') + '\n';
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
