const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sites = require('../../static/standalone/sites.json');
const { withPreview } = require('../scripts/link-previews.cjs');

function files(folder) {
  return fs.readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}

module.exports = function verifyStandalone(root) {
  for (const route of ['missions', 'missions.html'])
    assert(!fs.existsSync(path.join(root, route)), `${route}: missions must not be published on Main Branch`);
  for (const site of sites) {
    const source = path.join(__dirname, '../../static/standalone', site.path);
    const folder = path.join(root, site.path);
    const published = files(folder)
      .map((file) => path.relative(folder, file).split(path.sep).join('/'))
      .sort();
    const expected = files(source)
      .map((file) => path.relative(source, file).split(path.sep).join('/'))
      .sort();
    assert.deepEqual(published, expected, `${site.path}: published file list matches source`);
    assert(published.includes('index.html'), `${site.path}: missing index.html`);
    for (const file of published) {
      const original = fs.readFileSync(path.join(source, file));
      const expected = file.endsWith('.html')
        ? Buffer.from(withPreview(root, `${site.path}/${file}`, original.toString('utf8')))
        : original;
      assert(fs.readFileSync(path.join(folder, file)).equals(expected), `${site.path}/${file}: published bytes differ`);
    }
    for (const file of published.filter((file) => file.endsWith('.html'))) {
      const html = fs.readFileSync(path.join(folder, file), 'utf8');
      assert.match(html, /<meta name="robots" content="noindex, nofollow">/, `${site.path}/${file}: noindex`);
      const canonical = `https://main-branch.com/${site.path}/${file === 'index.html' ? '' : file}`;
      assert.equal((html.match(/<link rel="canonical"/g) || []).length, 1, 'One standalone canonical');
      assert(html.includes(`<link rel="canonical" href="${canonical}">`), 'Standalone canonical matches its route');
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
  console.log('Standalone source parity, noindex, canonicals and discovery exclusions pass.');
};
if (require.main === module) module.exports(path.resolve(__dirname, '../../dist'));
