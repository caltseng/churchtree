'use strict';
const { spawnSync } = require('node:child_process');

const budgets = Object.freeze({
  core: 110,
  fire: 30,
  data: 40,
  chromium: 20,
});

function checkBudget(name, seconds, enforce = Boolean(process.env.CI)) {
  const limit = budgets[name];
  if (limit === undefined) throw new Error(`Unknown CI budget: ${name}`);
  console.log(`${name}: ${seconds.toFixed(3)}s (budget: ${limit}s)`);
  if (enforce && seconds > limit) throw new Error(`${name} exceeded its CI budget`);
}

module.exports = { budgets, checkBudget };

if (require.main === module) {
  const [name, command, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(budgets, name) || !command) throw new Error('Usage: ci-budget.cjs <budget> <command> [args...]');
  const start = performance.now();
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.signal) throw new Error(`${command} terminated by ${result.signal}`);
  if (result.status !== 0) process.exitCode = result.status;
  else checkBudget(name, (performance.now() - start) / 1000, true);
}
