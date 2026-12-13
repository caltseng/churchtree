const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { stageBackend } = require('./backend-context.cjs');

const repo = path.resolve(__dirname, '../..');
const staged = path.join(repo, '.tmp', 'backend-context');
const site = path.join(repo, 'dist');
const read = (file) => fs.readFileSync(file, 'utf8');

test('Pages points to the staged backend and the fallback readers have their local assets', () => {
  const tag = read(path.join(repo, '.tmp', 'backend-tag')).trim();
  assert.match(tag, /^r-[0-9a-f]{20}$/);
  const origin = `https://${tag}---main-branch-production-am5wudfpdq-ue.a.run.app`;
  assert.ok(read(path.join(site, 'shared/backend-config.js')).includes(origin));

  const pageRoutes = new Set(['/wcf/', '/wsc/', '/wlc/', '/', '/westminster-standards/', '/prayer-globe/']);
  const verified = new Set();
  const resolveAsset = (pathname) =>
    path.join(staged, pathname.startsWith('/prayer-globe/') ? 'content' : 'reader-assets', pathname);
  function verifyAssets(html, page) {
    for (const [, ref] of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
      const url = new URL(ref, page);
      if (url.origin !== origin || pageRoutes.has(url.pathname)) continue;
      if (verified.has(url.pathname)) continue;
      verified.add(url.pathname);
      const file = resolveAsset(decodeURIComponent(url.pathname));
      assert.ok(fs.existsSync(file), `${page}: missing ${ref}`);
      if (url.pathname.endsWith('.css')) {
        for (const [, css] of read(file).matchAll(/url\(\s*["']?([^"')\s]+)/g)) {
          const dep = new URL(css, url);
          if (dep.origin === origin) {
            assert.ok(fs.existsSync(resolveAsset(dep.pathname)), `${ref}: missing ${css}`);
          }
          const globe = path.join(site, 'prayer-globe');
          assert.deepEqual(fs.readdirSync(globe), ['index.html'], 'Pages ships only the Globe handoff');
          const entry = read(path.join(globe, 'index.html'));
          assert.ok(entry.includes(`id="globe-entry-link" href="${origin}/prayer-globe/"`));
          assert.doesNotMatch(entry, /class="profile"|source_detail_|Prayer focuses|Supporting notes/);
          const globePage = read(path.join(staged, 'content/prayer-globe/index.html'));
          assert.match(globePage, /<article class="profile" id="lagos"/);
          assert.match(globePage, /Prayer focuses/);
          assert.match(globePage, /Source claim locators/);
          verifyAssets(globePage, `${origin}/prayer-globe/`);
          const globeConfig = read(path.join(staged, 'content/prayer-globe/content-config.js'));
          const { release } = JSON.parse(read(path.join(staged, 'content/release.json')));
          assert.equal(globeConfig, `window.MAIN_BRANCH_CONTENT = ${JSON.stringify({ release, origin: '' })};\n`);
        }
      }
    }
  }
  for (const [route, count] of Object.entries({ wcf: 33, wsc: 107, wlc: 196 })) {
    assert.ok(read(path.join(site, route, 'index.html')).includes(`${origin}/${route}/`));
    const readers = path.join(staged, 'content/readers', route);
    assert.equal(fs.readdirSync(readers).length, count);
    for (let number = 1; number <= count; number++) {
      verifyAssets(read(path.join(readers, `${number}.html`)), `${origin}/${route}/`);
    }
  }
  assert.equal(fs.existsSync(path.join(staged, 'reader-assets/index.html')), false);
  assert.equal(fs.existsSync(path.join(staged, 'reader-assets/church-history')), false);
});

test('only service inputs change the tag', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'backend-context-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const file of ['Dockerfile', 'go.mod', 'app', 'reader-assets']) {
    fs.cpSync(path.join(staged, file), path.join(fixture, file), { recursive: true });
  }
  const fixtureSite = path.join(fixture, 'reader-assets');
  const fixtureContent = path.join(fixture, 'content');
  fs.mkdirSync(path.join(fixtureContent, 'readers/wcf'), { recursive: true });
  fs.mkdirSync(path.join(fixtureContent, 'prayer-globe'));
  for (const file of [
    'release.json',
    'prayer-globe.json',
    'readers/wcf/2.html',
    'prayer-globe/index.html',
    'prayer-globe/globe.css',
  ]) {
    fs.writeFileSync(path.join(fixtureContent, file), 'content input');
  }
  const tag = () => stageBackend(fixture, fixtureSite, fixtureContent);
  const baseline = tag();
  for (const file of [
    'README.md',
    'app/cmd/main-branch/new_test.go',
    'reader-assets/index.html',
    'package-lock.json',
  ]) {
    fs.writeFileSync(path.join(fixture, file), 'non-service change');
  }
  assert.equal(tag(), baseline);
  for (const file of [
    'app/cmd/main-branch/main.go',
    'Dockerfile',
    'content/release.json',
    'content/prayer-globe.json',
    'content/prayer-globe/index.html',
    'content/prayer-globe/globe.css',
    'content/readers/wcf/2.html',
    'reader-assets/shared/theme-controls.css',
  ]) {
    const input = path.join(fixture, file);
    const original = fs.readFileSync(input);
    fs.appendFileSync(input, '\n');
    assert.notEqual(tag(), baseline, file);
    fs.writeFileSync(input, original);
  }
});
