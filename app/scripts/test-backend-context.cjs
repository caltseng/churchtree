const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { gzipSync } = require('node:zlib');
const { graphitiDirectory } = require('./build-graphiti.cjs');
const { stageBackend } = require('./backend-context.cjs');
const browserTest = require('./browser-test.cjs');
const smokeGoSite = require('./smoke-go-site.cjs');

const repo = path.resolve(__dirname, '../..');
const staged = path.join(repo, '.tmp', 'backend-context');
const contentFile = path.join(staged, 'content', 'release.json');
const site = path.join(repo, 'dist');
const read = (file) => fs.readFileSync(file, 'utf8');

test('gzip release smoke counts encoded GET bytes and validates the response', async (t) => {
  const release = 'a'.repeat(64);
  const api = `/api/v1/${release}`;
  const browserOrigins = ['https://main-branch.com', 'https://www.main-branch.com'];
  const globe = {
    schemaVersion: 2,
    places: {
      selection: {
        sources: ['un-wup-2025-f01', 'un-wup-2025-f21'].map((id) => ({ id })),
        next: {},
        exceptions: [],
        notes: [],
      },
      countries: [{ id: 'country', cityId: 'city' }],
      cities: [{ id: 'city', countryId: 'country', runnerUp: {}, longitude: 0, latitude: 0 }],
    },
    features: [
      {
        polygons: [
          [
            [
              [0, 0],
              [1, 0],
              [0, 1],
              [0, 0],
            ],
          ],
        ],
      },
    ],
    batches: [
      {
        sources: [],
        profiles: ['country', 'city'].map((placeId) => ({
          placeId,
          measures: [],
          items: [],
          context: { sources: [] },
          recent: { status: 'none-found' },
        })),
      },
    ],
  };
  const largeJson = JSON.stringify({ ...globe, padding: 'x'.repeat(400_001) });
  assert(Buffer.byteLength(largeJson) > 400_000);
  const valid = gzipSync(largeJson);
  const oversized = gzipSync(largeJson, { level: 0 });
  assert(valid.length < 400_000 && oversized.length > 400_000);
  let serveGlobe;
  const server = createServer((req, res) => {
    if (req.url === `${api}/prayer-globe`) {
      res.setHeader('content-type', 'application/json');
      res.setHeader('content-encoding', req.headers['accept-encoding'] === 'gzip' ? 'gzip' : 'identity');
      if (req.headers.origin) res.setHeader('access-control-allow-origin', req.headers.origin);
      if (req.method === 'HEAD') return res.end();
      return serveGlobe(res);
    }
    if (req.url === `${api}/nodes/pca`) {
      res.setHeader('content-type', 'application/json');
      return res.end('{"record":{"id":"pca"}}');
    }
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
  }).listen(0, '127.0.0.1');
  t.after(() => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    return closed;
  });
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  await t.test('passes without HEAD length and measures compressed, not decoded, bytes', async () => {
    serveGlobe = (res) => {
      res.write(valid);
      res.end();
    };
    const head = await fetch(`${origin}${api}/prayer-globe`, {
      method: 'HEAD',
      headers: { 'Accept-Encoding': 'gzip' },
    });
    assert.equal(head.headers.get('content-length'), null);
    assert.deepEqual(
      await smokeGoSite(origin, release, ...browserOrigins),
      browserOrigins.map((browserOrigin) => ({ browserOrigin, bytes: valid.length })),
    );
  });

  await t.test(
    'rejects over-budget streaming data before the server ends the response',
    { timeout: 5000 },
    async () => {
      let disconnected;
      serveGlobe = (res) => {
        disconnected = once(res, 'close');
        res.write(oversized);
      };
      await assert.rejects(smokeGoSite(origin, release), /exceeds 400,000 encoded bytes/);
      await disconnected;
    },
  );

  for (const [name, respond, error] of [
    [
      'wrong encoding',
      (res) => {
        res.setHeader('content-encoding', 'identity');
        res.end(valid);
      },
      /expected gzip/,
    ],
    ['malformed gzip', (res) => res.end('not gzip'), { code: 'Z_DATA_ERROR' }],
    ['trailing gzip data', (res) => res.end(Buffer.concat([valid, Buffer.from([0, 5])])), /trailing data after gzip/],
    ['malformed JSON', (res) => res.end(gzipSync('{')), SyntaxError],
    [
      'malformed UTF-8',
      (res) => res.end(gzipSync(Buffer.from([0x22, 0xff, 0x22]))),
      { code: 'ERR_ENCODING_INVALID_ENCODED_DATA' },
    ],
    ['wrong schema', (res) => res.end(gzipSync(JSON.stringify({ ...globe, schemaVersion: 1 }))), /schemaVersion 2/],
    [
      'malformed geometry after a valid feature',
      (res) => res.end(gzipSync(JSON.stringify({ ...globe, features: [...globe.features, { polygons: [{}] }] }))),
      /invalid Globe geometry/,
    ],
    [
      'incomplete schema 2',
      (res) =>
        res.end(
          gzipSync(
            JSON.stringify({
              ...globe,
              places: { ...globe.places, selection: undefined },
            }),
          ),
        ),
      TypeError,
    ],
    [
      'unrenderable briefing',
      (res) => {
        const [country, city] = globe.batches[0].profiles;
        const batches = [{ ...globe.batches[0], profiles: [country, { ...city, recent: undefined }] }];
        res.end(gzipSync(JSON.stringify({ ...globe, batches })));
      },
      /Globe briefing cannot render for city/,
    ],
    [
      'wrong origin',
      (res) => {
        res.setHeader('access-control-allow-origin', '*');
        res.end(valid);
      },
      /CORS/,
    ],
  ]) {
    await t.test(`rejects ${name}`, async () => {
      serveGlobe = respond;
      await assert.rejects(smokeGoSite(origin, release, browserOrigins[0]), error);
    });
  }
});

test('only API inputs are packaged and Pages pins their matching release', () => {
  const tag = read(path.join(repo, '.tmp', 'backend-tag')).trim();
  assert.match(tag, /^r-[0-9a-f]{20}$/);
  assert.deepEqual(fs.readdirSync(staged).sort(), ['Dockerfile', 'app', 'content', 'go.mod']);
  assert.deepEqual(fs.readdirSync(path.dirname(contentFile)).sort(), ['prayer-globe.json', 'release.json']);
  const config = read(path.join(site, 'shared/backend-config.js'));
  const origin = `https://${tag}---main-branch-production-am5wudfpdq-ue.a.run.app`;
  const { release } = JSON.parse(read(contentFile));
  for (const hostname of ['main-branch.com', 'www.main-branch.com', 'localhost']) {
    const window = {};
    vm.runInNewContext(config, { window, location: { hostname } });
    assert.equal(window.MAIN_BRANCH_CONTENT.release, release);
    assert.equal(window.MAIN_BRANCH_CONTENT.origin, hostname === 'localhost' ? '' : origin);
  }
  const version = createHash('sha256').update(config).digest('hex');
  for (const route of ['church-history', 'prayer-globe']) {
    assert.ok(read(path.join(site, route, 'index.html')).includes(`backend-config.js?v=${version}`));
  }
  for (const [route, count] of Object.entries({ wcf: 33, wsc: 107, wlc: 196 })) {
    for (let number = 1; number <= count; number++) {
      const file = route === 'wcf' || number % 10 === 1 ? number : 'redirect';
      const html = read(path.join(site, route, number === 1 ? 'index.html' : `${number}.html`));
      if (file === 'redirect') {
        assert.match(html, new RegExp(`url=(\\./|\\d+\\.html)#q-${number}"`));
      } else {
        assert.match(html, new RegExp(`id="${route === 'wcf' ? 'chapter' : 'q'}-${number}"`));
      }
      assert.doesNotMatch(html, /\.run\.app|backend-config\.js|content-client\.js/);
    }
  }
  require('./verify-public-privacy.cjs')(staged);
});

test('Go is API-only and ordinary Pages documents navigate without JavaScript', async () => {
  await browserTest(
    site,
    async ({ base, apiBase, browser }) => {
      await smokeGoSite(apiBase, JSON.parse(read(contentFile)).release);
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.goto(`${base}/wcf/`);
      await page.locator('.contents a[href="2.html#chapter-2"]').click();
      assert.equal(page.url(), `${base}/wcf/2.html#chapter-2`);
      await page.locator('#chapter-2').waitFor();
      await page.getByRole('link', { name: 'Main Branch home' }).first().click();
      assert.equal(page.url(), `${base}/`);
      await page.getByRole('heading', { level: 1 }).waitFor();
      for (const route of ['wsc', 'wlc']) {
        await page.goto(`${base}/${route}/`);
        await page
          .getByRole('navigation', { name: 'Question pages, bottom' })
          .getByRole('link', { name: 'Questions 11–20 →' })
          .click();
        assert.equal(page.url(), `${base}/${route}/11.html`);
        await page.locator('#q-11').waitFor();
      }
      await page.goto(`${base}/church-history/`);
      const notice = page.locator('noscript p');
      await notice.waitFor();
      assert.match(await notice.textContent(), /require JavaScript/);
      await notice.locator('a').click();
      assert.equal(page.url(), `${base}/global-church/`);
      await page.close();
    },
    { contentFile },
  );
});

test('one homepage click loads the Pages Globe and only fetches its data from Go', async () => {
  const { release } = JSON.parse(read(contentFile));
  await browserTest(
    site,
    async ({ browser, base: pages, apiBase }) => {
      const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
      await page.route(`${pages}/shared/backend-config.js?*`, (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: `window.MAIN_BRANCH_CONTENT = ${JSON.stringify({ release, origin: apiBase })};`,
        }),
      );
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
      await page.locator('.graphiti-globe > #globe-canvas').waitFor();
      await page.locator('#directory [data-place-link="lagos"]').tap();
      await page.locator('#lagos .source-note-link').first().waitFor();
      assert.equal(page.url(), `${pages}/prayer-globe/#lagos`);
      assert.deepEqual(documents, [`${pages}/prayer-globe/`]);
      assert.ok(assets.some((url) => url.startsWith(`${pages}/prayer-globe/render.js?`)));
      assert.ok(assets.some((url) => url.startsWith(`${pages}/prayer-globe/globe.css?`)));
      assert.equal(await page.locator('html').getAttribute('data-globe-renderer'), 'graphiti');
      assert.ok(assets.some((url) => url.startsWith(`${pages}/${graphitiDirectory}/adapter.js?v=`)));
      assert.ok(assets.includes(`${pages}/${graphitiDirectory}/globe-browser.js`));
      assert.ok(assets.includes(`${pages}/${graphitiDirectory}/globe.js`));
      assert.ok(assets.every((url) => new URL(url).origin === pages));
      const api = await data;
      assert.equal(api.url(), `${apiBase}/api/v1/${release}/prayer-globe`);
      assert.equal(api.status(), 200);
      assert.equal((await api.allHeaders())['access-control-allow-origin'], pages);
      const body = await api.json();
      assert(body.features[0].polygons.length && body.batches[0].profiles.length);
    },
    { contentFile },
  );
});

test('only service inputs change the tag', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'backend-context-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const file of ['Dockerfile', 'go.mod', 'app', 'content']) {
    fs.cpSync(path.join(staged, file), path.join(fixture, file), { recursive: true });
  }
  const tag = () => stageBackend(fixture, path.join(fixture, 'content'));
  const baseline = tag();
  for (const file of [
    'README.md',
    'app/cmd/main-branch/new_test.go',
    'dist/index.html',
    'content/readers/wcf/2.html',
  ]) {
    const output = path.join(fixture, file);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, 'non-service change');
  }
  assert.equal(tag(), baseline);
  for (const file of [
    'app/cmd/main-branch/main.go',
    'Dockerfile',
    'content/release.json',
    'content/prayer-globe.json',
  ]) {
    const input = path.join(fixture, file);
    const original = fs.readFileSync(input);
    fs.appendFileSync(input, '\n');
    assert.notEqual(tag(), baseline, file);
    fs.writeFileSync(input, original);
  }
});
