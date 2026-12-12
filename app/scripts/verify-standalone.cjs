const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const sites = require('../../static/standalone/sites.json');

function files(folder) {
  return fs.readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}

module.exports = function verifyStandalone(root) {
  for (const site of sites) {
    for (const [name, expected] of Object.entries(site.files)) {
      const file = path.join(__dirname, '../../static/standalone', site.path, name);
      const actual = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      assert.equal(actual, expected, `Vendored snapshot SHA-256 mismatch: ${site.path}/${name}`);
    }
    const folder = path.join(root, site.path);
    const published = files(folder).map((file) => path.relative(folder, file).split(path.sep).join('/'));
    assert.deepEqual(published.sort(), Object.keys(site.files).sort(), 'Publish only the explicit runtime file list');
    for (const file of published.filter((file) => file.endsWith('.html'))) {
      const html = fs.readFileSync(path.join(folder, file), 'utf8');
      assert.match(html, /<meta name="robots" content="noindex, nofollow">/, `${site.path}/${file}: noindex`);
      const canonical = `https://main-branch.com/${site.path}/${file === 'index.html' ? '' : file}`;
      assert.equal((html.match(/<link rel="canonical"/g) || []).length, 1, 'One standalone canonical');
      assert(html.includes(`href="${canonical}"`), 'Standalone canonical matches its published route');
      assert(!/href=["'](?:playground|futures)\.html/i.test(html), 'No old concept destinations');
      assert(!/All concepts|Try concept 01/i.test(html), 'Do not publish the concept switcher');
    }
  }
  const discovery =
    /pink\.foundation|Pink Foundation|missionary discernment|["'](?:https:\/\/(?:www\.)?main-branch\.com)?(?:\.\.\/|\/)*(?:pink|missions)(?:\/|\.html)/i;
  for (const file of files(root)) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (sites.some((site) => relative.startsWith(site.path + '/'))) continue;
    if (/\.(?:html|js|json|xml|txt|webmanifest)$/.test(file))
      assert(!discovery.test(fs.readFileSync(file, 'utf8')), relative + ': unlisted site leaked into discovery');
  }
  const release = path.resolve(root, '../.tmp/content/release.json');
  if (fs.existsSync(release))
    assert(!discovery.test(fs.readFileSync(release, 'utf8')), 'Unlisted pages must not enter backend search');
  console.log('Standalone snapshot hashes, runtime allowlists, noindex and discovery exclusions pass.');
};
if (require.main === module) module.exports(path.resolve(__dirname, '../../dist'));
