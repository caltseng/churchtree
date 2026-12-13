const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createHash } = require('node:crypto');
const { stageBackend } = require('./backend-context.cjs');
const browserTest = require('./browser-test.cjs');
const createServer = require('./test-server.cjs');
const smokeGoSite = require('./smoke-go-site.cjs');

const repo = path.resolve(__dirname, '../..');
const staged = path.join(repo, '.tmp', 'backend-context');
const stagedSite = path.join(staged, 'site');
const contentFile = path.join(staged, 'content', 'release.json');
const site = path.join(repo, 'dist');
const read = (file) => fs.readFileSync(file, 'utf8');

test('Pages and Go resolve to the same API release without a self-referential tag', () => {
  const tag = read(path.join(repo, '.tmp', 'backend-tag')).trim();
  assert.match(tag, /^r-[0-9a-f]{20}$/);
  const origin = `https://${tag}---main-branch-production-am5wudfpdq-ue.a.run.app`;
  for (const [root, expected] of [
    [site, origin],
    [stagedSite, "origin: ''"],
  ]) {
    const config = read(path.join(root, 'shared/backend-config.js'));
    assert.ok(config.includes(expected));
    const version = createHash('sha256').update(config).digest('hex');
    assert.ok(read(path.join(root, 'church-history/index.html')).includes(`backend-config.js?v=${version}`));
  }

  const pageRoutes = new Set(['/wcf/', '/wsc/', '/wlc/', '/', '/westminster-standards/', '/prayer-globe/']);
  const verified = new Set();
  const resolveAsset = (pathname) => path.join(stagedSite, pathname);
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
  const globe = path.join(site, 'prayer-globe');
  assert.deepEqual(fs.readdirSync(globe).sort(), [
    'controller.js',
    'globe.css',
    'globe.js',
    'index.html',
    'model.js',
    'render.js',
  ]);
  const globePage = read(path.join(globe, 'index.html'));
  assert.match(globePage, /id="globe-canvas"/);
  assert.doesNotMatch(globePage, /globe-entry-link|class="profile"|source_detail_|public-data/);
  const globeConfig = read(path.join(site, 'shared/backend-config.js'));
  const { release } = JSON.parse(read(contentFile));
  assert.ok(globeConfig.includes(`release: "${release}"`));
  assert.ok(globePage.includes(`backend-config.js?v=${createHash('sha256').update(globeConfig).digest('hex')}`));
  assert.ok(!fs.existsSync(path.join(staged, 'content/prayer-globe')));
  const goHome = read(path.join(stagedSite, 'index.html'));
  assert.match(goHome, /"route":"https:\/\/main-branch\.com\/prayer-globe\/"/);
  assert.match(goHome, /href="https:\/\/main-branch\.com\/prayer-globe\/"/);
  assert.doesNotMatch(read(path.join(stagedSite, 'wcf/index.html')), /id="reader-status"/);
  for (const name of ['CNAME', '.nojekyll', 'app', 'docs', 'history', 'research', '.git', 'prayer-globe']) {
    assert.ok(!fs.existsSync(path.join(stagedSite, name)), name);
  }
  require('./verify-public-privacy.cjs')(stagedSite);
});

test('Go serves the staged release, including navigation without JavaScript', async () => {
  await browserTest(
    stagedSite,
    async ({ base, browser }) => {
      await smokeGoSite(base, JSON.parse(read(contentFile)).release);
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.goto(`${base}/wcf/?chapter=2#chapter-2`);
      await page.locator('#chapter-2').waitFor();
      await page.getByRole('link', { name: 'Main Branch home' }).first().click();
      assert.equal(page.url(), `${base}/`);
      await page.getByRole('heading', { name: /rabbit trails/i }).waitFor();
      await page.close();
    },
    { contentFile },
  );
});

test('one homepage click loads the Pages Globe and only fetches its data from Go', async (t) => {
  const pagesServer = createServer(site);
  await new Promise((resolve, reject) => {
    pagesServer.once('error', reject);
    pagesServer.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => pagesServer.close((err) => (err ? reject(err) : resolve()))));
  const pages = `http://127.0.0.1:${pagesServer.address().port}`;
  const { release } = JSON.parse(read(contentFile));
  await browserTest(
    stagedSite,
    async ({ browser, base }) => {
      const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
      await page.route(`${pages}/shared/backend-config.js?*`, async (route) => {
        const response = await route.fetch();
        const config = (await response.text()).replace(
          /location\.hostname === "main-branch\.com" \|\| location\.hostname === "www\.main-branch\.com" \? "https:\/\/r-[0-9a-f]{20}---main-branch-production-am5wudfpdq-ue\.a\.run\.app" : ''/,
          JSON.stringify(base),
        );
        await route.fulfill({ response, body: config });
      });
      await page.goto(pages);
      const goto = page.waitForResponse((response) => response.url() === `${pages}/prayer-globe/`);
      const data = page.waitForResponse(
        (response) => response.url().endsWith('/prayer-globe') && response.request().resourceType() === 'fetch',
      );
      const assets = [];
      const documents = [];
      page.on('request', (request) => {
        if (request.resourceType() === 'document') documents.push(request.url());
        if (['script', 'stylesheet'].includes(request.resourceType())) assets.push(request.url());
      });
      await page.locator('.toy[data-id="prayer-globe"] a.toy-trigger').tap();
      const document = await goto;
      assert.equal(document.status(), 200);
      assert.equal(document.request().redirectedFrom(), null);
      await page.locator('#globe-canvas').waitFor();
      await page.locator('#directory [data-place-link="lagos"]').tap();
      await page.locator('#lagos .source-note-link').first().waitFor();
      assert.equal(page.url(), `${pages}/prayer-globe/#lagos`);
      assert.deepEqual(documents, [`${pages}/prayer-globe/`]);
      assert.ok(assets.some((url) => url.startsWith(`${pages}/prayer-globe/render.js?`)));
      assert.ok(assets.some((url) => url.startsWith(`${pages}/prayer-globe/globe.css?`)));
      assert.ok(assets.every((url) => new URL(url).origin === pages));
      const api = await data;
      assert.equal(api.url(), `${base}/api/v1/${release}/prayer-globe`);
      assert.equal(api.status(), 200);
      assert.equal((await api.allHeaders())['access-control-allow-origin'], pages);
      const body = await api.json();
      assert(body.features[0].polygons.length && body.batches[0].profiles.length);
    },
    { contentFile, allowedOrigins: pages },
  );
});

test('only service inputs change the tag', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'backend-context-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const file of ['Dockerfile', 'go.mod', 'app']) {
    fs.cpSync(path.join(staged, file), path.join(fixture, file), { recursive: true });
  }
  const fixtureSite = path.join(fixture, 'site');
  const fixtureContent = path.join(fixture, 'content');
  for (const name of ['index.html', 'shared/theme-controls.css', 'pink/explore.html', 'prayer-globe/render.js']) {
    const file = path.join(fixtureSite, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'site input');
  }
  fs.mkdirSync(path.join(fixtureContent, 'readers/wcf'), { recursive: true });
  for (const file of ['release.json', 'prayer-globe.json', 'readers/wcf/2.html']) {
    fs.writeFileSync(path.join(fixtureContent, file), 'content input');
  }
  const tag = () => stageBackend(fixture, fixtureSite, fixtureContent);
  const baseline = tag();
  for (const file of [
    'README.md',
    'app/cmd/main-branch/new_test.go',
    'package-lock.json',
    'site/prayer-globe/render.js',
  ]) {
    fs.writeFileSync(path.join(fixture, file), 'non-service change');
  }
  assert.equal(tag(), baseline);
  for (const file of [
    'app/cmd/main-branch/main.go',
    'Dockerfile',
    'content/release.json',
    'content/prayer-globe.json',
    'content/readers/wcf/2.html',
    'site/index.html',
    'site/pink/explore.html',
    'site/shared/theme-controls.css',
  ]) {
    const input = path.join(fixture, file);
    const original = fs.readFileSync(input);
    fs.appendFileSync(input, '\n');
    assert.notEqual(tag(), baseline, file);
    fs.writeFileSync(input, original);
  }
});
