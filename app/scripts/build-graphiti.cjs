const fs = require('node:fs/promises');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');

const revision = '23fa4c30c57b5075d2c838f7478bc183dd8517ad';
// Calendar ticks, pinned axis, lane titles and compact density (Graphiti #27). The shared
// index, temporal, viewport and gesture modules are unchanged between the two revisions.
const timelineRevision = 'eba126c13f323bfaa1e2df29d529981a623d3721';
const globeRevision = 'd114158331a6fb164e43bad62176d784e809e6d0';
const globeDirectory = `shared/graphiti/prayer-globe/${globeRevision}`;
// Lineage and quantitative bars need a newer Graphiti than the timeline and pie modules.
const comparisonRevision = '03968a84329ed180de36ada549bd15e91d474c23';
const comparisonFiles = ['src/lineage.ts', 'src/bars.ts', 'src/bars-browser.ts', 'src/bars-browser.css'];
const pinned = (pin, files) => files.map((file) => [pin, file]);
// Pinned, dependency-free browser modules and their redistribution notices.
const files = [
  ...pinned(revision, [
    'src/index.ts',
    'src/temporal.ts',
    'src/timeline-gestures.ts',
    'src/timeline-viewport.ts',
    'src/pie.ts',
    'src/pie-browser.ts',
    'src/pie-browser.css',
    'LICENSE',
  ]),
  ...pinned(timelineRevision, [
    'src/timeline.ts',
    'src/timeline-annotations.ts',
    'src/timeline-browser.ts',
    'src/timeline-calendar.ts',
    'src/timeline-plot.ts',
    'src/timeline-browser.css',
    'THIRD_PARTY_NOTICES.md',
  ]),
];

async function publishRevision(target, files, adapters) {
  const assets = await Promise.all(
    files.map(async ([pin, file]) => {
      const upstream = `https://raw.githubusercontent.com/caltseng/graphiti/${pin}/`;
      const response = await fetch(upstream + file, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Graphiti ${pin}: ${file} returned HTTP ${response.status}`);
      const source = await response.text();
      return file.endsWith('.ts')
        ? [path.basename(file, '.ts') + '.js', stripTypeScriptTypes(source)]
        : [path.basename(file), source];
    }),
  );
  await fs.mkdir(target, { recursive: true });
  await Promise.all([
    ...assets.map(([name, content]) => fs.writeFile(path.join(target, name), content)),
    ...adapters.map(([name, source]) => fs.copyFile(path.join(__dirname, source), path.join(target, name))),
  ]);
}

module.exports = async function buildGraphiti(output) {
  if (!stripTypeScriptTypes) throw new Error('The Graphiti build requires Node.js 24.');
  await Promise.all([
    publishRevision(path.join(output, 'shared', 'graphiti'), files, [
      ['timeline-adapter.js', '../shared/graphiti-timeline.mjs'],
      ['affiliation-pie.js', '../us-denominations/graphiti-pie.mjs'],
    ]),
    publishRevision(path.join(output, 'shared', 'graphiti'), pinned(comparisonRevision, comparisonFiles), [
      ['affiliation-bars.js', '../us-denominations/graphiti-bars.mjs'],
    ]),
    publishRevision(
      path.join(output, globeDirectory),
      pinned(globeRevision, ['src/globe.ts', 'LICENSE', 'THIRD_PARTY_NOTICES.md']),
      [['adapter.js', '../prayer-globe/graphiti-globe.mjs']],
    ),
  ]);
};
module.exports.globeDirectory = globeDirectory;
