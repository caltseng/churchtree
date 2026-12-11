const fs = require('fs');
const path = require('path');
const repo = path.resolve(__dirname, '..');
const output = path.join(repo, 'dist');
const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const { spawnSync } = require('child_process');
const shell = require('./page-shell.cjs');
const { writeRelease } = require('./content-release.cjs');
const config = readJSON(path.join(repo, 'site.config.json'));
for (const script of [
  'scripts/build-home.cjs',
  'word-made-fire/build.cjs',
  'westminster/build.cjs',
  'westminster/build-catechisms.cjs',
  'us-denominations/build.cjs',
  'country-history/build.cjs',
  'prayer-globe/build.cjs',
]) {
  const result = spawnSync(process.execPath, [path.join(repo, script)], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Page build failed: ' + script);
}
// Delete only this build's fixed output directory; refuse a redirected target.
if (
  path.dirname(output) !== repo ||
  path.basename(output) !== 'dist' ||
  (fs.existsSync(output) && fs.lstatSync(output).isSymbolicLink())
)
  throw new Error('Unsafe build output directory');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'data'), { recursive: true });
const data = { nodes: [], edges: [], events: [], sources: [], citations: [] };
for (const type of ['sources', 'citations'])
  data[type].push(...readJSON(path.join(repo, 'data/common', type + '.json')));
for (const set of fs.readdirSync(path.join(repo, 'data/sets')).sort()) {
  const folder = path.join(repo, 'data/sets', set);
  if (!fs.statSync(folder).isDirectory()) continue;
  for (const type of Object.keys(data)) {
    const file = path.join(folder, type + '.json');
    if (!fs.existsSync(file)) {
      if (['nodes', 'edges'].includes(type)) throw new Error('Missing ' + file);
      continue;
    }
    const rows = readJSON(file);
    if (!Array.isArray(rows)) throw new Error('Expected an array in ' + file);
    data[type].push(...rows);
  }
}
const contentDir = path.join(repo, '.tmp', 'content');
fs.mkdirSync(contentDir, { recursive: true });
const validationBundle = path.join(contentDir, 'validation-data.js');
fs.writeFileSync(validationBundle, 'window.CHURCHTREE_DATA = ' + JSON.stringify(data) + ';\n');
const validation = spawnSync(process.execPath, [path.join(repo, 'scripts', 'validate-data.cjs'), validationBundle], {
  stdio: 'inherit',
});
if (validation.status !== 0) throw new Error('Content validation failed');
const release = writeRelease(data, path.join(contentDir, 'release.json'));
const bundle =
  '// Generated from local JSON sources. Do not edit by hand.\nwindow.CHURCHTREE_DATA = ' +
  JSON.stringify({ ...release.graph, release: release.release, events: [], sources: [], citations: [] }) +
  ';\n';
fs.writeFileSync(path.join(output, 'data/data.js'), bundle);
const allowed = new Set(config.publicExtensions);
function copyPublic(source, destination) {
  const relative = path.relative(repo, source).split(path.sep).join('/');
  if (
    relative === 'assets/brand/logos' ||
    /^assets\/brand\/(?:warm-pages|word-made-fire)\.png$/.test(relative) ||
    /^assets\/word-made-fire\/[^/]+\.jpeg$/.test(relative)
  )
    return;
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) throw new Error('Symlinks cannot be published: ' + source);
  if (stat.isDirectory()) {
    for (const child of fs.readdirSync(source).sort())
      copyPublic(path.join(source, child), path.join(destination, child));
  } else if (allowed.has(path.extname(source))) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
  }
}
for (const name of config.publicDirectories) {
  if (!name || name.startsWith('.') || path.resolve(repo, name) !== path.join(repo, name) || name.includes('..'))
    throw new Error('Invalid public directory: ' + name);
  if (fs.existsSync(path.join(repo, name))) copyPublic(path.join(repo, name), path.join(output, name));
  if (name === 'assets')
    copyPublic(
      path.join(repo, 'assets/brand/logos/main-branch.svg'),
      path.join(output, 'assets/brand/main-branch.svg'),
    );
}
// Route inputs and build tooling live beside the page but are never copied recursively.
const countryFiles = config.countryHistories.flatMap((country) =>
  ['index.html', 'public-data.js'].map((file) => country.path + file),
);
for (const name of [...(config.publicFiles || []), ...countryFiles]) {
  const source = path.resolve(repo, name);
  if (
    !name ||
    path.isAbsolute(name) ||
    !source.startsWith(repo + path.sep) ||
    name.split(/[\\/]/).some((part) => part === '..' || part.startsWith('.')) ||
    !fs.lstatSync(source).isFile() ||
    !allowed.has(path.extname(source))
  )
    throw new Error('Invalid public file: ' + name);
  // The Westminster Confession reader is published at /wcf/.
  copyPublic(source, path.join(output, name.replace(/^westminster\//, 'wcf/')));
}
const revision = process.env.GITHUB_SHA || '';
require('./publish-standalone.cjs')(repo, output);
if (revision && !/^[0-9a-f]{40,64}$/.test(revision)) throw new Error('Invalid GitHub revision');
const productionOrigin = revision
  ? `https://r-${revision.slice(0, 20)}---main-branch-production-am5wudfpdq-ue.a.run.app`
  : null;
fs.writeFileSync(
  path.join(output, 'shared', 'backend-config.js'),
  `window.MAIN_BRANCH_CONTENT = { release: ${JSON.stringify(release.release)}, origin: location.hostname === 'main-branch.com' || location.hostname === 'www.main-branch.com' ? ${JSON.stringify(productionOrigin)} : '' };\n`,
);
for (const [route, title] of [
  ['wcf', 'Westminster Confession of Faith'],
  ['wsc', 'Westminster Shorter Catechism'],
  ['wlc', 'Westminster Larger Catechism'],
]) {
  if (!fs.existsSync(path.join(output, route, 'index.html'))) continue;
  const page = `<!doctype html><html lang="en"><head>${shell.head({
    title: `${title} · Main Branch`,
    description: `Read the ${title}.`,
    canonical: `https://${config.domain}/${route}/`,
  })}<script defer src="../shared/backend-config.js"></script><script defer src="../shared/reader-loader.js"></script></head><body>${shell.header(
    {
      className: 'site-header',
      skipTarget: 'reading',
      skipLabel: 'Skip to reading',
    },
  )}<main id="reading"><h1>${title}</h1><p id="reader-status" role="status">Loading reading…</p><noscript><p>JavaScript is unavailable. <a href="${productionOrigin || ''}/${route}/">Open the reader on the content server</a>.</p></noscript></main></body></html>`;
  fs.writeFileSync(path.join(output, route, 'index.html'), page);
}
// Preserve existing bookmarks, including chapter and section fragments.
fs.mkdirSync(path.join(output, 'westminster'), { recursive: true });
fs.writeFileSync(
  path.join(output, 'westminster/index.html'),
  `<!doctype html><html lang="en"><head>${shell.head({
    title: 'Westminster Confession · Main Branch',
    description: 'The Westminster Confession reader has moved to /wcf/.',
    canonical: `https://${config.domain}/wcf/`,
  })}<script>location.replace('../wcf/'+location.search+location.hash);</script><noscript><meta http-equiv="refresh" content="0;url=../wcf/"></noscript></head><body>${shell.skipLink('main', 'Skip to reader link')}<main id="main" tabindex="-1"><p>The reader has moved to <a href="../wcf/">the Westminster Confession</a>.</p></main></body></html>`,
);

fs.writeFileSync(path.join(output, 'CNAME'), config.domain + '\n');
fs.writeFileSync(path.join(output, '.nojekyll'), '');
function files(directory) {
  return fs.readdirSync(directory).flatMap((name) => {
    const file = path.join(directory, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}
const published = files(output);
// Version CSS dependencies before hashing their parent stylesheets in page URLs.
const versionedCSS = new Set();
function versionCSS(file, visiting = new Set()) {
  if (versionedCSS.has(file)) return;
  if (visiting.has(file)) throw new Error('Circular CSS dependency: ' + file);
  visiting.add(file);
  const text = fs.readFileSync(file, 'utf8').replace(/url\(\s*(["']?)([^"')\s]+)\1\s*\)/g, (_, quote, url) => {
    if (!/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url) && /\.css(?:[?#]|$)/i.test(url)) {
      const clean = decodeURIComponent(url.split(/[?#]/)[0]);
      versionCSS(clean.startsWith('/') ? path.join(output, clean) : path.resolve(path.dirname(file), clean), visiting);
    }
    return `url(${quote}${shell.asset(url, path.dirname(file), output)}${quote})`;
  });
  fs.writeFileSync(file, text);
  visiting.delete(file);
  versionedCSS.add(file);
}
for (const file of published.filter((file) => file.endsWith('.css'))) versionCSS(file);
function versionHTML(file, directory) {
  const html = fs
    .readFileSync(file, 'utf8')
    .replace(
      /\b(src|data-src|href|poster|data-layers)\s*=\s*(["'])([^"']+)\2/g,
      (_, attribute, quote, url) =>
        `${attribute}=${quote}${shell.asset(url.replaceAll('&amp;', '&'), directory, output).replaceAll('&', '&amp;')}${quote}`,
    );
  fs.writeFileSync(file, html);
}
for (const file of published.filter((file) => file.endsWith('.html'))) versionHTML(file, path.dirname(file));
for (const route of ['wcf', 'wsc', 'wlc']) {
  const folder = path.join(contentDir, 'readers', route);
  for (const file of fs.readdirSync(folder)) versionHTML(path.join(folder, file), path.join(output, route));
}
console.log(`Built dist/: ${data.nodes.length} nodes; website assets only.`);
