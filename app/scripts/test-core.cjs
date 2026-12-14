'use strict';
// Runs the core suites in concurrent lanes. Each suite starts its own static
// server, Go content service and browser on ephemeral ports and writes
// distinct screenshots, so they are independent. Suites are listed longest
// first (measured hosted CI seconds) so idle lanes pick up the shorter ones.
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const repo = path.resolve(__dirname, '../..');
const suites = [
  { name: 'mobile', runs: [['app/scripts/test-overview-touch.cjs'], ['app/scripts/test-mobile.cjs']] },
  {
    name: 'desktop',
    runs: [
      ['app/scripts/test-explorer.cjs'],
      ['app/scripts/test-content-delivery.cjs'],
      ['app/scripts/test-pages-backend.cjs'],
    ],
  },
  { name: 'fire', runs: [['--test', 'app/word-made-fire/test-tracking.cjs'], ['app/word-made-fire/test-browser.cjs']] },
  { name: 'features', runs: [['app/scripts/test-features.cjs']] },
  { name: 'reader', runs: [['app/westminster/test-reader.cjs'], ['app/westminster/test-catechisms.cjs']] },
  {
    name: 'guards',
    runs: [
      ['app/scripts/test-build-guards.cjs'],
      ['app/scripts/test-timeline-model.cjs'],
      ['app/scripts/test-public-privacy.cjs'],
    ],
  },
];

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.once('error', (error) => resolve({ code: 1, output: output + error.stack + '\n' }));
    child.once('close', (code, signal) => resolve({ code: code ?? 1, signal, output }));
  });
}

async function runSuite(suite) {
  const start = performance.now();
  let output = '';
  for (const args of suite.runs) {
    output += `> node ${args.join(' ')}\n`;
    const result = await run(args);
    output += result.output;
    if (result.code !== 0) {
      output += `exited with ${result.signal || result.code}\n`;
      return { ...suite, ok: false, seconds: (performance.now() - start) / 1000, output };
    }
  }
  return { ...suite, ok: true, seconds: (performance.now() - start) / 1000, output };
}

async function main() {
  const lanes = Math.max(1, Number(process.env.CORE_TEST_LANES) || Math.min(3, os.availableParallelism()));
  const queue = [...suites];
  const results = [];
  const start = performance.now();
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (let suite = queue.shift(); suite; suite = queue.shift()) {
        const result = await runSuite(suite);
        process.stdout.write(
          `\n=== ${result.name}: ${result.ok ? 'passed' : 'FAILED'} in ${result.seconds.toFixed(1)}s\n`,
        );
        process.stdout.write(result.output);
        results.push(result);
      }
    }),
  );
  const failed = results.filter((result) => !result.ok);
  console.log(
    `\nCore suites in ${lanes} lanes: ${((performance.now() - start) / 1000).toFixed(1)}s (` +
      results.map((result) => `${result.name} ${result.seconds.toFixed(1)}s`).join(', ') +
      ')',
  );
  if (failed.length) {
    console.error('Failed core suites: ' + failed.map((result) => result.name).join(', '));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
