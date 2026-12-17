'use strict';

const { cases } = require('./browser-quarantine.json');

const passLine = (id) => `[quarantine] PASS ${id}`;

async function quarantined(id, check) {
  if (!Object.hasOwn(cases, id)) throw new Error(`Unregistered browser quarantine: ${id}`);
  const { CHURCHTREE_TEST_QUARANTINE: mode } = process.env;
  if (mode === 'skip') {
    console.log(`[quarantine] SKIP ${id}: ${cases[id].investigation}`);
    return false;
  }
  if (mode !== undefined && mode !== 'report') throw new Error(`Invalid browser quarantine mode: ${mode}`);
  await check();
  if (mode === 'report') console.log(passLine(id));
  return true;
}

module.exports = { passLine, quarantined };
