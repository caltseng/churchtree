const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const siteAssets = [
  'assets/brand/main-branch.svg',
  'shared/brand.css',
  'shared/catechisms.css',
  'shared/content-client.js',
  'shared/reading.css',
  'shared/search-normalize.js',
  'shared/theme-controls.css',
  'shared/theme.css',
  'shared/theme.js',
  'wcf/content.json',
  'wcf/pca-audit.json',
  'wcf/reader.css',
  'wcf/reader.js',
  'wcf/scripture-proofs.json',
  'wcf/study-notes.json',
  'wcf/study-sources.json',
];

function files(root, dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = `${dir}/${entry.name}`;
    return entry.isDirectory() ? files(root, name) : [name];
  });
}

function stageBackend(repo, site, content) {
  const context = path.join(repo, '.tmp', 'backend-context');
  fs.rmSync(context, { recursive: true, force: true });
  const hash = createHash('sha256');
  function include(root, source, target = source) {
    const bytes = fs.readFileSync(path.join(root, source));
    const file = path.join(context, target);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    hash.update(JSON.stringify([target, bytes.length]));
    hash.update(bytes);
  }
  for (const file of ['Dockerfile', 'go.mod', 'go.sum']) {
    if (file !== 'go.sum' || fs.existsSync(path.join(repo, file))) include(repo, file);
  }
  for (const file of files(repo, 'app/cmd').sort()) {
    if (!file.endsWith('_test.go') && !file.split('/').includes('testdata')) include(repo, file);
  }
  for (const file of [
    'release.json',
    'prayer-globe.json',
    ...files(content, 'readers').sort(),
    ...files(content, 'prayer-globe').sort(),
  ]) {
    include(content, file, `content/${file}`);
  }
  for (const file of siteAssets) include(site, file, `reader-assets/${file}`);
  return `r-${hash.digest('hex').slice(0, 20)}`;
}

module.exports = { stageBackend };
