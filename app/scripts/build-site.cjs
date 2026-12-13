const fs = require('fs');
const path = require('path');
const repo = path.resolve(__dirname, '../..');
const output = path.join(repo, 'dist');
const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const { spawnSync } = require('child_process');
const shell = require('./page-shell.cjs');
const { writeRelease } = require('./content-release.cjs');
const config = readJSON(path.join(repo, 'site.config.json'));
for (const script of [
  'app/home/build-home.cjs',
  'app/word-made-fire/build.cjs',
  'app/westminster/build.cjs',
  'app/westminster/build-catechisms.cjs',
  'app/us-denominations/build.cjs',
  'app/country-history/build.cjs',
  'app/prayer-globe/build.cjs',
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
  data[type].push(...readJSON(path.join(repo, 'history/denominations/common', type + '.json')));
for (const set of fs.readdirSync(path.join(repo, 'history/denominations/sets')).sort()) {
  const folder = path.join(repo, 'history/denominations/sets', set);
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
const validation = spawnSync(process.execPath, [path.join(repo, 'app/scripts/validate-data.cjs'), validationBundle], {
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
    relative === 'static/assets/brand/logos' ||
    /^static\/assets\/brand\/(?:warm-pages|word-made-fire)\.png$/.test(relative) ||
    /^static\/assets\/word-made-fire\/[^/]+\.jpeg$/.test(relative)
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
for (const entry of config.publicDirectories) {
  const sourceName = typeof entry === 'string' ? entry : entry.source;
  const destinationName = typeof entry === 'string' ? entry : entry.destination;
  if (
    !sourceName ||
    !destinationName ||
    [sourceName, destinationName].some(
      (name) =>
        path.isAbsolute(name) ||
        name.split(/[\\/]/).some((part) => !part || part === '.' || part === '..' || part.startsWith('.')),
    )
  )
    throw new Error('Invalid public directory: ' + JSON.stringify(entry));
  const source = path.resolve(repo, sourceName),
    destination = path.resolve(output, destinationName);
  if (!source.startsWith(repo + path.sep) || !destination.startsWith(output + path.sep))
    throw new Error('Public directory escapes its root: ' + JSON.stringify(entry));
  if (fs.existsSync(source)) copyPublic(source, destination);
  if (destinationName === 'assets')
    copyPublic(
      path.join(repo, 'static/assets/brand/logos/main-branch.svg'),
      path.join(output, 'assets/brand/main-branch.svg'),
    );
}
// Route inputs and build tooling live beside the page but are never copied recursively.
const countryFiles = config.countryHistories.flatMap((country) =>
  ['index.html', 'public-data.js'].map((file) => ({
    source: country.path + file,
    destination: country.path + file,
  })),
);
for (const entry of [...(config.publicFiles || []), ...countryFiles]) {
  const sourceName = typeof entry === 'string' ? entry : entry.source;
  const destinationName = typeof entry === 'string' ? entry.replace(/^westminster\//, 'wcf/') : entry.destination;
  const source = path.resolve(repo, sourceName),
    destination = path.resolve(output, destinationName);
  if (
    !sourceName ||
    !destinationName ||
    [sourceName, destinationName].some(
      (name) =>
        path.isAbsolute(name) ||
        name.split(/[\\/]/).some((part) => !part || part === '.' || part === '..' || part.startsWith('.')),
    ) ||
    !source.startsWith(repo + path.sep) ||
    !destination.startsWith(output + path.sep) ||
    !fs.lstatSync(source).isFile() ||
    !allowed.has(path.extname(source)) ||
    !allowed.has(path.extname(destination))
  )
    throw new Error('Invalid public file: ' + JSON.stringify(entry));
  copyPublic(source, destination);
}
const versionedCSS = new Set();
for (const file of files(output).filter((file) => file.endsWith('.css'))) versionCSS(file);
const globeSite = path.join(output, 'prayer-globe');
const globeContent = path.join(contentDir, 'prayer-globe');
fs.writeFileSync(
  path.join(globeSite, 'content-config.js'),
  `window.MAIN_BRANCH_CONTENT = ${JSON.stringify({ release: release.release, origin: '' })};\n`,
);
versionHTML(path.join(globeSite, 'index.html'), globeSite);
fs.rmSync(globeContent, { recursive: true, force: true });
const deploy = process.env.CHURCHTREE_DEPLOY === 'true';
if (deploy) {
  fs.renameSync(globeSite, globeContent);
} else {
  fs.cpSync(globeSite, globeContent, { recursive: true });
}
for (const route of ['wcf', 'wsc', 'wlc']) {
  const folder = path.join(contentDir, 'readers', route);
  for (const file of fs.readdirSync(folder)) versionHTML(path.join(folder, file), path.join(output, route));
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

function files(directory) {
  return fs.readdirSync(directory).flatMap((name) => {
    const file = path.join(directory, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}
// Version CSS dependencies before hashing their parent stylesheets in page URLs.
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
function writeBackendConfig(origin) {
  const expression = origin
    ? `location.hostname === ${JSON.stringify(config.domain)} || location.hostname === ${JSON.stringify(`www.${config.domain}`)} ? ${JSON.stringify(origin)} : ''`
    : "''";
  fs.writeFileSync(
    path.join(output, 'shared', 'backend-config.js'),
    `window.MAIN_BRANCH_CONTENT = { release: ${JSON.stringify(release.release)}, origin: ${expression} };\n`,
  );
}

writeBackendConfig();
const pages = files(output).filter((file) => file.endsWith('.html'));
for (const file of pages) versionHTML(file, path.dirname(file));
// Standalone runtime files are already in their published form.
require('../standalone/publish-standalone.cjs')(repo, output);

// Hash the same-origin site before adding Pages links that depend on the resulting tag.
const backendTag = deploy ? require('./backend-context.cjs').stageBackend(repo, output, contentDir) : null;
const productionOrigin = backendTag ? `https://${backendTag}---main-branch-production-am5wudfpdq-ue.a.run.app` : null;
if (backendTag) {
  fs.writeFileSync(path.join(repo, '.tmp', 'backend-tag'), backendTag + '\n');
  writeBackendConfig(productionOrigin);
  for (const file of pages) {
    if (fs.readFileSync(file, 'utf8').includes('backend-config.js')) versionHTML(file, path.dirname(file));
  }
  const { renderEntry } = require('../prayer-globe/build.cjs');
  const entry = path.join(globeSite, 'index.html');
  fs.mkdirSync(globeSite);
  fs.writeFileSync(entry, renderEntry(productionOrigin));
  versionHTML(entry, globeSite);
}
for (const { id: route, title } of config.westminsterDocuments || []) {
  const file = path.join(output, route, 'index.html');
  const page = `<!doctype html><html lang="en"><head>${shell.head({
    title: `${title} · Main Branch`,
    description: `Read the ${title}.`,
    canonical: `https://${config.domain}/${route}/`,
  })}<script defer src="../shared/backend-config.js"></script><script defer src="../shared/content-client.js"></script><script defer src="../shared/reader-loader.js"></script></head><body>${shell.header(
    {
      className: 'site-header',
      skipTarget: 'reading',
      skipLabel: 'Skip to reading',
    },
  )}<main id="reading"><h1>${title}</h1><p id="reader-status" role="status">Loading reading…</p><noscript><p>JavaScript is unavailable. <a href="${productionOrigin || ''}/${route}/">Open the reader on the content server</a>.</p></noscript></main></body></html>`;
  fs.writeFileSync(file, page);
  versionHTML(file, path.dirname(file));
}
fs.writeFileSync(path.join(output, 'CNAME'), config.domain + '\n');
fs.writeFileSync(path.join(output, '.nojekyll'), '');
console.log(`Built dist/: ${data.nodes.length} nodes; website assets only.`);
