const fs = require('node:fs/promises');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');

const revision = '23fa4c30c57b5075d2c838f7478bc183dd8517ad';
const upstream = `https://raw.githubusercontent.com/caltseng/graphiti/${revision}/`;
// Pinned, dependency-free browser modules and their redistribution notices.
const files = [
  'src/index.ts',
  'src/temporal.ts',
  'src/timeline.ts',
  'src/timeline-browser.ts',
  'src/timeline-gestures.ts',
  'src/timeline-plot.ts',
  'src/timeline-viewport.ts',
  'src/timeline-browser.css',
  'src/pie.ts',
  'src/pie-browser.ts',
  'src/pie-browser.css',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
];

module.exports = async function buildGraphiti(output) {
  if (!stripTypeScriptTypes) throw new Error('The Graphiti build requires Node.js 24.');
  const assets = await Promise.all(
    files.map(async (file) => {
      const response = await fetch(upstream + file, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Graphiti ${revision}: ${file} returned HTTP ${response.status}`);
      const source = await response.text();
      return file.endsWith('.ts')
        ? [path.basename(file, '.ts') + '.js', stripTypeScriptTypes(source)]
        : [path.basename(file), source];
    }),
  );
  const target = path.join(output, 'shared', 'graphiti');
  await fs.mkdir(target, { recursive: true });
  await Promise.all([
    ...assets.map(([name, content]) => fs.writeFile(path.join(target, name), content)),
    fs.copyFile(path.join(__dirname, '../church-history/graphiti-pilot.mjs'), path.join(target, 'pilot.js')),
    fs.copyFile(path.join(__dirname, '../us-denominations/graphiti-pie.mjs'), path.join(target, 'affiliation-pie.js')),
  ]);
};
