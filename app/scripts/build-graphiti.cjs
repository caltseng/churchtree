const fs = require('node:fs/promises');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');

const pieRevision = 'dba27eb4aa4ec7f560497b5330164cb2cbddeec9';
// Integrated timeline levels: overview, phone overview, cards, groups, routes, previews, months and events,
// vertical columns, selected story and level transitions.
const timelineRevision = '38acf6fac32c69d0837dfb1aa0ac2b8621262052';
const globeRevision = 'b5a6d0db01ef2724174ed31f39199b9ba2c8732f';
const globeDirectory = `shared/graphiti/prayer-globe/${globeRevision}`;
const comparisonRevision = '03968a84329ed180de36ada549bd15e91d474c23';
const comparisonFiles = ['src/lineage.ts', 'src/bars.ts', 'src/bars-browser.ts', 'src/bars-browser.css'];
const pinned = (pin, files) => files.map((file) => [pin, file]);
// Pinned, dependency-free browser modules and their redistribution notices.
const files = [
  ...pinned(pieRevision, ['src/pie.ts', 'src/pie-browser.ts', 'src/pie-mount.ts', 'src/pie-browser.css', 'LICENSE']),
  ...pinned(timelineRevision, [
    'src/index.ts',
    'src/temporal.ts',
    'src/timeline-gestures.ts',
    'src/timeline-viewport.ts',
    'src/timeline.ts',
    'src/timeline-annotations.ts',
    'src/timeline-browser.ts',
    'src/timeline-calendar.ts',
    'src/timeline-detail-cards.ts',
    'src/timeline-detail-routes.ts',
    'src/timeline-groups.ts',
    'src/timeline-key.ts',
    'src/timeline-level.ts',
    'src/timeline-months.ts',
    'src/timeline-motion.ts',
    'src/timeline-overview.ts',
    'src/timeline-phone-overview.ts',
    'src/timeline-plot.ts',
    'src/timeline-preview.ts',
    'src/timeline-route-plot.ts',
    'src/timeline-story.ts',
    'src/timeline-vertical.ts',
    'src/timeline-browser.css',
    'src/timeline-3d.ts',
    'src/timeline-scene.ts',
    'src/spatial-camera.ts',
    'src/spatial-renderer.ts',
    'src/spatial-view.ts',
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
      pinned(globeRevision, ['src/globe.ts', 'src/globe-browser.ts', 'LICENSE', 'THIRD_PARTY_NOTICES.md']),
      [['adapter.js', '../prayer-globe/graphiti-globe.mjs']],
    ),
  ]);
};
module.exports.globeDirectory = globeDirectory;
