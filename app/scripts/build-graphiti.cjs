const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const revision = '500d019f51b6691d0b9e16fe7cf26fb7e7f2191b';
const graphitiDirectory = `shared/graphiti/${revision}`;

module.exports = async function buildGraphiti(output) {
  const target = path.join(output, graphitiDirectory);
  const archive = path.join(__dirname, '../graphiti', `graphiti-${revision}.tgz`);
  await fs.mkdir(target, { recursive: true });
  // GNU tar treats Windows drive letters in archive names as remote hosts.
  execFileSync('tar', ['-xzf', '-'], {
    cwd: target,
    input: await fs.readFile(archive),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  await Promise.all(
    Object.entries({
      'loader.js': '../graphiti/loader.js',
      'timeline-adapter.js': '../shared/graphiti-timeline.mjs',
      'affiliation-pie.js': '../us-denominations/graphiti-pie.mjs',
      'affiliation-bars.js': '../us-denominations/graphiti-bars.mjs',
      'adapter.js': '../prayer-globe/graphiti-globe.mjs',
    }).map(([name, source]) => fs.copyFile(path.join(__dirname, source), path.join(target, name))),
  );
};
module.exports.graphitiDirectory = graphitiDirectory;
