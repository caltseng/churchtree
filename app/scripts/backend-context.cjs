const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

function files(root, dir = '') {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.name.startsWith('.') || (!entry.isDirectory() && !entry.isFile())) {
      throw new Error('Invalid service build input: ' + path.join(root, name));
    }
    return entry.isDirectory() ? files(root, name) : [name];
  });
}

function stageBackend(repo, site, content, pagesOrigin) {
  const context = path.join(repo, '.tmp', 'backend-context');
  fs.rmSync(context, { recursive: true, force: true });
  const hash = createHash('sha256');
  function include(root, source, target = source, bytes = fs.readFileSync(path.join(root, source))) {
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
  for (const file of ['release.json', 'prayer-globe.json', ...files(content, 'readers').sort()]) {
    include(content, file, `content/${file}`);
  }
  for (const file of files(site).sort()) {
    if (file.startsWith('prayer-globe/')) continue;
    if (file === 'index.html' && pagesOrigin) {
      const globe = new URL('/prayer-globe/', pagesOrigin).href;
      const home = fs
        .readFileSync(path.join(site, file), 'utf8')
        .replace('"route":"prayer-globe/"', `"route":"${globe}"`)
        .replace('href="prayer-globe/"', `href="${globe}"`);
      include(site, file, `site/${file}`, Buffer.from(home));
    } else include(site, file, `site/${file}`);
  }
  return `r-${hash.digest('hex').slice(0, 20)}`;
}

module.exports = { stageBackend };
