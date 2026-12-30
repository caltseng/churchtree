const fs = require('fs'),
  path = require('path'),
  vm = require('node:vm'),
  assert = require('node:assert/strict'),
  { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..'),
  fixtures = path.join(root, '.tmp', 'build-guard-checks');
const htmlEscape = require('../shared/html-escape.js');
const { asset } = require('./page-shell.cjs');
const { graphitiDirectory } = require('./build-graphiti.cjs');
const { createHash } = require('node:crypto');
const fireData = require('../word-made-fire/data.cjs');
const buildFire = require('../word-made-fire/build.cjs');
const catalog = require('../word-made-fire/catalog.js');
const sourceReceipt = JSON.parse(fs.readFileSync(path.join(root, 'app', fireData.playback.sourceReceipt.file), 'utf8'));
for (const recording of fireData.playback.songs) {
  const original = sourceReceipt.songs.find((song) => song.sunoId === recording.sunoId);
  if (!original) {
    const delivered = fireData.delivery.songs.find((song) => song.sunoId === recording.sunoId);
    assert(
      fireData.delivery.additions?.some((addition) => addition.sunoIds.includes(recording.sunoId)),
      'Later export must be a recorded addition: ' + recording.sunoId,
    );
    for (const field of ['sha256', 'bytes', 'storageGeneration'])
      assert.equal(delivered.sourceExport[field], recording[field], 'Added export ' + field + ': ' + recording.sunoId);
    continue;
  }
  for (const field of ['originalTitle', 'sha256', 'bytes', 'storageGeneration'])
    assert.equal(recording[field], original[field], 'Original export ' + field + ': ' + recording.sunoId);
  for (const field of ['durationSeconds', 'sampleRateHz', 'channels'])
    assert.equal(recording.audio[field], original.audio[field], 'Original audio ' + field + ': ' + recording.sunoId);
}
for (const change of [{ file: '../escape' }, { sha256: '0'.repeat(64) }]) {
  const invalid = structuredClone(fireData);
  Object.assign(invalid.playback.sourceReceipt, change);
  assert.throws(() => buildFire(invalid), /Original Suno export receipt changed/);
}
for (const change of [
  { bytes: 0 },
  { sha256: 'not-a-digest' },
  { storageGeneration: 'invalid' },
  { audio: { durationSeconds: 0 } },
]) {
  const invalid = structuredClone(fireData);
  Object.assign(invalid.playback.songs[0], change);
  assert.throws(() => catalog.validate(invalid), /Mismatched playback mapping/);
}
{
  const invalid = structuredClone(fireData);
  invalid.delivery.removals = [
    { revision: 'reappeared', sunoIds: [invalid.songs[0].id], retainedObjects: [{ generation: '1' }] },
  ];
  assert.throws(() => catalog.validate(invalid), /Invalid delivery removal/);
}
const browser = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'app/shared/html-escape.js'), 'utf8'), browser);
vm.runInContext(fs.readFileSync(path.join(root, 'app/us-denominations/view.js'), 'utf8'), browser);
for (const helpers of [htmlEscape, browser.HTMLEscape]) {
  assert.equal(helpers.esc(`<&>"' &amp;`), '&lt;&amp;&gt;&quot;&#39; &amp;amp;');
  assert.equal(helpers.escReader(`<&>"' &amp;`), "&lt;&amp;>&quot;' &amp;amp;");
  assert.deepEqual([null, undefined, 0, false].map(helpers.esc), ['null', 'undefined', '0', 'false']);
  assert.deepEqual([null, undefined, 0, false].map(helpers.escNullable), ['', '', '0', 'false']);
  assert.equal(helpers.esc('Plain text'), 'Plain text');
}
if (
  path.dirname(fixtures) !== path.join(root, '.tmp') ||
  path.basename(fixtures) !== 'build-guard-checks' ||
  (fs.existsSync(fixtures) && fs.lstatSync(fixtures).isSymbolicLink())
)
  throw Error('Unsafe fixture path');
fs.rmSync(fixtures, { recursive: true, force: true });
fs.mkdirSync(fixtures, { recursive: true });
function run(script, arg) {
  return spawnSync(process.execPath, [path.join(__dirname, script), arg], { encoding: 'utf8' });
}
const data = {
  nodes: [{ id: 'a', name: 'Fixture', start_year: 1600, citations: ['missing'] }],
  edges: [{ id: 'bad', from_id: 'a', to_id: 'absent' }],
  events: [],
  sources: [],
  citations: [],
};
const file = path.join(fixtures, 'bad-data.js');
fs.writeFileSync(file, 'window.CHURCHTREE_DATA=' + JSON.stringify(data) + ';');
const bad = run('validate-data.cjs', file);
assert.notEqual(bad.status, 0);
assert.match(bad.stderr, /Dangling edge/);
assert.match(bad.stderr, /Unresolved citation/);
const site = path.join(fixtures, 'site');
const graphiti = path.join(site, graphitiDirectory);
fs.mkdirSync(graphiti, { recursive: true });
fs.writeFileSync(path.join(site, 'CNAME'), 'main-branch.com\n');
fs.writeFileSync(path.join(site, 'index.html'), '<link rel="stylesheet" href="missing.css">');
const missing = run('verify-site.cjs', site);
assert.notEqual(missing.status, 0);
assert.match(missing.stderr, /missing missing.css/);
fs.writeFileSync(path.join(site, 'missing.css'), '');
assert.equal(run('verify-site.cjs', site).status, 0);
const oldGraphitiAsset = path.join(path.dirname(graphiti), 'timeline-adapter.js');
fs.writeFileSync(oldGraphitiAsset, '');
const mixedGraphiti = run('verify-site.cjs', site);
assert.notEqual(mixedGraphiti.status, 0);
assert.match(mixedGraphiti.stderr, /Graphiti assets must share one revision directory/);
fs.unlinkSync(oldGraphitiAsset);
fs.mkdirSync(path.join(site, 'app'));
const exposed = run('verify-site.cjs', site);
assert.notEqual(exposed.status, 0);
assert.match(exposed.stderr, /Development files must not be published/);
const buildCountry = require('../country-history/build.cjs');
const country = {
  ...require('../../site.config.json').countryHistories[0],
  path: 'fixture-history/',
  title: 'Fixture <country> & "$&"',
  searchPlaceholder: 'Try "fixture" <search>',
};
const directory = path.join(fixtures, country.path);
fs.mkdirSync(directory);
const countrySource = path.join(fixtures, country.source);
fs.mkdirSync(countrySource, { recursive: true });
for (const name of ['data.cjs', 'reading.cjs', 'observations.cjs'])
  fs.copyFileSync(path.join(root, country.source, name), path.join(countrySource, name));
const fixtureCountryCode = path.join(fixtures, 'app/country-history');
fs.mkdirSync(fixtureCountryCode, { recursive: true });
fs.copyFileSync(path.join(root, 'app/country-history/records.cjs'), path.join(fixtureCountryCode, 'records.cjs'));
const { data: countryData } = buildCountry(country, { root: fixtures, domain: 'fixture.example' });
function assertCompactBundle(file, name, expected) {
  const text = fs.readFileSync(file, 'utf8');
  const payload = text
    .slice(text.indexOf(' = ') + 3)
    .trim()
    .replace(/;$/, '');
  assert(!/[\r\n\t]/.test(payload), 'Bundle payload must not contain indentation or line breaks');
  assert.equal(payload, JSON.stringify(JSON.parse(payload)).replace(/</g, '\\u003c'));
  const context = { window: {} };
  vm.runInNewContext(text, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window[name])), JSON.parse(JSON.stringify(expected)));
}
assertCompactBundle(path.join(directory, 'public-data.js'), 'COUNTRY_HISTORY_DATA', countryData);
const generated = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
assert(generated.includes('Church in Fixture &lt;country&gt; &amp; &quot;$&amp;&quot;'));
assert(generated.includes('placeholder="Try &quot;fixture&quot; &lt;search&gt;"'));
assert(generated.includes('https://fixture.example/fixture-history/'));
assert(generated.includes('../country-history/controller.js'));
assert(!generated.includes('{{'));
assert.throws(() => buildCountry({ ...country, path: '../escape/' }, { root: fixtures }), /Invalid country path/);
assert.throws(() => buildCountry({ ...country, lastVerified: '2024-02-30' }, { root: fixtures }));
assert.throws(
  () => buildCountry({ ...country, pageDescription: '' }, { root: fixtures }),
  /Missing country pageDescription/,
);
const fixtureScripts = path.join(fixtures, 'app/scripts');
fs.mkdirSync(fixtureScripts);
fs.copyFileSync(path.join(__dirname, 'build-site.cjs'), path.join(fixtureScripts, 'build-site.cjs'));
fs.mkdirSync(path.join(fixtures, 'app/templates'));
fs.copyFileSync(
  path.join(root, 'app/templates/trainyobrain-redirect.html'),
  path.join(fixtures, 'app/templates/trainyobrain-redirect.html'),
);
const fixtureStandalone = path.join(fixtures, 'app/standalone');
fs.mkdirSync(fixtureStandalone);
fs.copyFileSync(
  path.join(root, 'app/standalone/publish-standalone.cjs'),
  path.join(fixtureStandalone, 'publish-standalone.cjs'),
);
const fixtureSnapshot = path.join(fixtures, 'static/standalone');
const fixtureRuntime = path.join(fixtureSnapshot, 'unlisted');
fs.mkdirSync(fixtureRuntime, { recursive: true });
const preview = (id, route) => ({
  id,
  path: route,
  title: `${id} fixture`,
  description: 'Fixture description',
  shareImageAlt: 'Fixture art',
});
const html = (route, head = '') =>
  `<html><head><link rel="canonical" href="https://fixture.example/${route}">${head}</head><body>Fixture</body></html>`;
fs.writeFileSync(
  path.join(fixtureSnapshot, 'sites.json'),
  JSON.stringify([{ path: 'unlisted', linkPreviews: [preview('pink', '')] }]),
);
const runtimeHTML = html('unlisted/', '<link rel="stylesheet" href="site.css">');
fs.writeFileSync(path.join(fixtureRuntime, 'index.html'), runtimeHTML);
fs.writeFileSync(path.join(fixtureRuntime, 'site.css'), '');
for (const name of ['content-release.cjs', 'validate-data.cjs', 'citation-references.cjs', 'link-previews.cjs'])
  fs.copyFileSync(path.join(__dirname, name), path.join(fixtureScripts, name));
// This fixture exercises the public-file guard, not Graphiti publication.
fs.writeFileSync(path.join(fixtureScripts, 'build-graphiti.cjs'), 'module.exports = async () => {};');
fs.mkdirSync(path.join(fixtures, 'app/shared'), { recursive: true });
for (const name of ['search-normalize.js', 'html-escape.js'])
  fs.copyFileSync(path.join(root, 'app/shared', name), path.join(fixtures, 'app/shared', name));
fs.mkdirSync(path.join(fixtures, 'shared'), { recursive: true });
for (const route of ['wcf', 'wsc', 'wlc'])
  fs.mkdirSync(path.join(fixtures, '.tmp', 'content', 'readers', route), { recursive: true });
fs.writeFileSync(
  path.join(fixtureScripts, 'page-shell.cjs'),
  `module.exports = require(${JSON.stringify(path.join(__dirname, 'page-shell.cjs'))});`,
);
for (const script of [
  'app/home/build-home.cjs',
  'app/word-made-fire/build.cjs',
  'app/word-made-fire/tracking.cjs',
  'app/westminster/build.cjs',
  'app/westminster/build-catechisms.cjs',
  'app/us-denominations/build.cjs',
  'app/prayer-globe/build.cjs',
]) {
  fs.mkdirSync(path.dirname(path.join(fixtures, script)), { recursive: true });
  fs.writeFileSync(path.join(fixtures, script), '');
}
fs.writeFileSync(
  path.join(fixtures, 'app/country-history/build.cjs'),
  `const build = require(${JSON.stringify(path.join(root, 'app/country-history/build.cjs'))});
const config = require('../../site.config.json');
for (const country of config.countryHistories) build(country, {root: require('path').resolve(__dirname, '../..'), domain: config.domain});`,
);
fs.mkdirSync(path.join(fixtures, 'history/denominations/common'), { recursive: true });
fs.mkdirSync(path.join(fixtures, 'history/denominations/sets'));
const fixturePresentation = { bodies: {}, relationships: {}, periods: [] };
fs.writeFileSync(path.join(fixtures, 'history/denominations/presentation.json'), JSON.stringify(fixturePresentation));
for (const type of ['sources', 'citations'])
  fs.writeFileSync(path.join(fixtures, 'history/denominations/common', type + '.json'), '[]');
const fixtureSet = path.join(fixtures, 'history/denominations/sets/fixture');
fs.mkdirSync(fixtureSet);
const fixtureNodes = [{ id: 'fixture', name: 'Keep  double spaces\nand a newline', start_year: 1600 }];
fs.writeFileSync(path.join(fixtureSet, 'nodes.json'), JSON.stringify(fixtureNodes));
fs.writeFileSync(path.join(fixtureSet, 'edges.json'), '[]');
const assets = [...generated.matchAll(/\b(?:src|href)="([^"]+\.(?:js|css|svg))"/g)]
  .map((match) => match[1])
  .filter((url) => !/^https?:/.test(url))
  .map((url) => path.relative(fixtures, path.resolve(directory, url)).split(path.sep).join('/'));
for (const name of [...assets, 'shared/theme-controls.css', 'assets/brand/logos/main-branch.svg']) {
  if (name === country.path + 'public-data.js') continue;
  const file = name.startsWith('country-history/')
    ? path.join(fixtures, 'app', name)
    : name.startsWith('assets/')
      ? path.join(fixtures, 'static', name)
      : path.join(fixtures, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
}
fs.writeFileSync(path.join(fixtures, 'shared/theme.css'), '@import url("theme-controls.css");');
const globeFixture = html('prayer-globe/', '<script src="../shared/backend-config.js"></script>');
fs.writeFileSync(path.join(fixtures, 'app/prayer-globe/index.html'), globeFixture);
fs.writeFileSync(path.join(fixtures, 'index.html'), html(''));
fs.mkdirSync(path.join(fixtures, 'wcf'));
fs.writeFileSync(path.join(fixtures, 'wcf/index.html'), html('wcf/'));
const fixtureImages = path.join(fixtures, 'static/assets/link-previews');
fs.mkdirSync(fixtureImages, { recursive: true });
for (const file of [
  'apple-touch-icon.png',
  ...['home', 'prayer-globe', 'wcf', 'pink', country.id].map((id) => id + '.jpg'),
])
  fs.copyFileSync(path.join(root, 'static/assets/link-previews', file), path.join(fixtureImages, file));
fs.writeFileSync(
  path.join(fixtures, 'site.config.json'),
  JSON.stringify({
    domain: 'fixture.example',
    home: preview('home', ''),
    pages: [preview('prayer-globe', 'prayer-globe/')],
    optionalPages: [preview('optional', 'optional/')],
    westminsterDocuments: [preview('wcf', 'wcf/')],
    shareAliases: { 'westminster/': 'wcf/' },
    publicDirectories: ['shared', { source: 'static/assets', destination: 'assets' }],
    publicExtensions: ['.html', '.js', '.css', '.svg', '.jpg', '.png'],
    publicFiles: [
      'index.html',
      'wcf/index.html',
      ...[...assets.filter((name) => name.startsWith('country-history/')), 'prayer-globe/index.html'].map((name) => ({
        source: 'app/' + name,
        destination: name,
      })),
    ],
    countryHistories: [country],
  }),
);
const registered = spawnSync(process.execPath, [path.join(fixtureScripts, 'build-site.cjs')], { encoding: 'utf8' });
assert.equal(registered.status, 0, registered.stderr);
const previews = require(path.join(fixtureScripts, 'link-previews.cjs'));
const publishedRoot = path.join(fixtures, 'dist');
assert(!fs.existsSync(path.join(publishedRoot, 'optional/index.html')));
assert.deepEqual(fs.readdirSync(path.join(publishedRoot, 'trainyobrain')), ['index.html']);
const withoutVersions = (markup) => markup.replace(/\?v=[a-f0-9]{64}/g, '');
assert.equal(
  withoutVersions(fs.readFileSync(path.join(publishedRoot, 'prayer-globe/index.html'), 'utf8')),
  withoutVersions(previews.withPreview(publishedRoot, 'prayer-globe/index.html', globeFixture)),
);
assert.equal(
  fs.readFileSync(path.join(publishedRoot, 'unlisted/index.html'), 'utf8'),
  previews.withPreview(publishedRoot, 'unlisted/index.html', runtimeHTML),
);
{
  const file = path.join(publishedRoot, 'index.html');
  const original = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, original.replace(/<meta property="og:title"[^>]*>/, ''));
  assert.throws(() => previews.verify(publishedRoot, [file]), /og:title/);
  fs.writeFileSync(file, original.replace('https://fixture.example/assets/link-previews/home.jpg', '/relative.jpg'));
  assert.throws(() => previews.verify(publishedRoot, [file]), /og:image/);
  fs.writeFileSync(file, original);
  const image = path.join(publishedRoot, 'assets/link-previews/home.jpg');
  const jpeg = fs.readFileSync(image);
  fs.unlinkSync(image);
  assert.throws(() => previews.verify(publishedRoot, [file]), /ENOENT.*home\.jpg/);
  fs.writeFileSync(image, '<svg/>');
  assert.throws(() => previews.verify(publishedRoot, [file]), /expected JPEG bytes/);
  const scan = jpeg.indexOf(Buffer.from([0xff, 0xda]));
  assert(scan > 0);
  fs.writeFileSync(image, Buffer.concat([jpeg.subarray(0, scan), jpeg.subarray(-2)]));
  assert.throws(() => previews.verify(publishedRoot, [file]), /incomplete JPEG/);
  fs.writeFileSync(image, Buffer.concat([jpeg.subarray(0, scan), Buffer.from('ffda000201ffd9', 'hex')]));
  assert.throws(() => previews.verify(publishedRoot, [file]), /incomplete JPEG/);
  fs.writeFileSync(image, jpeg.subarray(0, -2));
  assert.throws(() => previews.verify(publishedRoot, [file]), /incomplete JPEG/);
  fs.writeFileSync(image, jpeg);
  const icon = path.join(publishedRoot, 'assets/link-previews/apple-touch-icon.png');
  const png = fs.readFileSync(icon);
  fs.writeFileSync(icon, png.subarray(0, 33));
  assert.throws(() => previews.withPreview(publishedRoot, 'index.html', html('')), /incomplete PNG/);
  const partialData = Buffer.from('00000001494441547800000000', 'hex');
  partialData.writeUInt32BE(require('node:zlib').crc32(partialData.subarray(4, 9)), 9);
  fs.writeFileSync(icon, Buffer.concat([png.subarray(0, 33), partialData, png.subarray(-12)]));
  assert.throws(() => previews.withPreview(publishedRoot, 'index.html', html('')), /invalid PNG image data/);
  fs.writeFileSync(icon, png);
}
const publishStandalone = require(path.join(fixtureStandalone, 'publish-standalone.cjs'));
for (const name of ['.private.txt', 'unchecked.HTML']) {
  const file = path.join(fixtureRuntime, name);
  fs.writeFileSync(file, 'Not public');
  assert.throws(() => publishStandalone(fixtures, path.join(fixtures, 'blocked')), /Invalid standalone runtime entry/);
  fs.unlinkSync(file);
}
const publishedHTML = fs.readFileSync(path.join(fixtures, 'dist', country.path, 'index.html'), 'utf8');
assert.equal(
  withoutVersions(publishedHTML),
  withoutVersions(previews.withPreview(publishedRoot, country.path + 'index.html', generated)),
);
const fixtureRelease = JSON.parse(fs.readFileSync(path.join(fixtures, '.tmp', 'content', 'release.json'), 'utf8'));
assertCompactBundle(path.join(fixtures, 'dist/data/data.js'), 'CHURCHTREE_DATA', {
  ...fixtureRelease.graph,
  release: fixtureRelease.release,
  presentation: { ...fixturePresentation, events: [] },
  events: [],
  sources: [],
  citations: [],
});
const assetFile = path.join(fixtures, 'shared/theme-controls.css');
const firstVersion = asset('shared/theme-controls.css?mode=dark#controls', fixtures, fixtures);
assert.equal(asset(firstVersion, fixtures, fixtures), firstVersion, 'Versioning is idempotent');
fs.writeFileSync(assetFile, 'body { color: red; }');
assert.notEqual(
  asset('shared/theme-controls.css?mode=dark#controls', fixtures, fixtures),
  firstVersion,
  'Changed bytes change the version',
);
assert.match(firstVersion, /\?mode=dark&v=[a-f0-9]{64}#controls$/);
for (const url of ['https://cdn.example/a.js', '//cdn.example/a.css', 'data:image/png;base64,abc', '#graph', '../wcf/'])
  assert.equal(asset(url, fixtures, fixtures), url);
assert.throws(() => asset('missing.js', fixtures, fixtures), /ENOENT/);
assert.throws(() => asset('../escape.js', fixtures, fixtures), /Asset escapes site/);
function checkVersions(directory, standaloneRoutes, siteRoot = directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (directory !== siteRoot || !standaloneRoutes.includes(entry.name))
        checkVersions(file, standaloneRoutes, siteRoot);
      continue;
    }
    if (!/\.(?:html|css)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const refs = file.endsWith('.html')
      ? [...text.matchAll(/\b(?:src|data-src|href|poster|data-layers)=["']([^"']+)["']/g)]
      : [...text.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)];
    for (const [, ref] of refs) {
      if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(ref)) continue;
      const url = new URL(
        ref.replaceAll('&amp;', '&'),
        'https://fixture.example/' + path.relative(siteRoot, file).split(path.sep).join('/'),
      );
      if (!/\.(?:css|js|json|svg|png|jpe?g|webp|gif|ico|avif|woff2?)$/i.test(url.pathname)) continue;
      const expected = createHash('sha256')
        .update(fs.readFileSync(path.join(siteRoot, decodeURIComponent(url.pathname))))
        .digest('hex');
      assert.deepEqual(url.searchParams.getAll('v'), [expected], path.relative(siteRoot, file) + ': ' + ref);
    }
  }
}
checkVersions(path.join(fixtures, 'dist'), ['unlisted']);
checkVersions(
  path.join(root, 'dist'),
  require('../../static/standalone/sites.json').map((site) => site.path),
);
console.log('Broken data, missing assets and exposed development files are rejected.');
