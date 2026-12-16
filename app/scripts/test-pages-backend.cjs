'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const createServer = require('./test-server.cjs');

const repo = path.resolve(__dirname, '../..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const release = JSON.parse(fs.readFileSync(path.join(repo, '.tmp', 'content', 'release.json'), 'utf8')).release;

async function run() {
  const site = createServer(root);
  await new Promise((resolve, reject) => {
    site.once('error', reject);
    site.listen(0, '127.0.0.1', resolve);
  });
  const siteOrigin = `http://127.0.0.1:${site.address().port}`;
  process.env.ALLOWED_ORIGINS = siteOrigin;
  try {
    await browserTest(root, async ({ browser, apiBase: apiOrigin }) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      let origin = apiOrigin;
      await page.route(/\/shared\/backend-config\.js(?:\?.*)?$/, (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: `window.MAIN_BRANCH_CONTENT = ${JSON.stringify({ release, origin })};`,
        }),
      );
      await page.goto(siteOrigin + '/church-history/');
      await page.getByRole('button', { name: 'Search church history' }).click();
      await page.locator('#search').fill('PCA');
      await page.getByRole('button', { name: /^PCA ·/ }).click();
      await page.locator('#ancestry').waitFor();
      assert(await page.locator('#details .source a').count());

      await page.route(`${apiOrigin}/**`, (route) => route.abort());
      const readerAPIRequests = [];
      const recordAPI = (request) => {
        if (new URL(request.url()).origin === apiOrigin) readerAPIRequests.push(request.url());
      };
      page.on('request', recordAPI);
      for (const [url, target, selector] of [
        ['/wcf/?chapter=2#chapter-2', '/wcf/2.html#chapter-2', '#chapter-2'],
        ['/wsc/?question=3#q-3', '/wsc/#q-3', '#q-3'],
        ['/wlc/?question=14#q-14', '/wlc/11.html#q-14', '#q-14'],
        ['/wlc/4.html#q-4', '/wlc/#q-4', '#q-4'],
      ]) {
        await page.goto(siteOrigin + url);
        await page.locator(selector).waitFor();
        assert.equal(page.url(), siteOrigin + target);
        await page.waitForFunction((id) => {
          const target = document.querySelector(id);
          if (!target) return false;
          const { top, bottom } = target.getBoundingClientRect();
          return top < innerHeight && bottom > 0;
        }, selector);
      }
      assert.deepEqual(readerAPIRequests, [], 'Static readers must not contact the unavailable API');
      page.off('request', recordAPI);

      origin = null;
      await page.route('https://d3js.org/**', (route) => route.abort());
      const requests = [];
      page.on('request', (request) => {
        if (new URL(request.url()).pathname.includes('/api/')) requests.push(request.url());
      });
      await page.goto(siteOrigin + '/church-history/');
      await page.locator('#graph').filter({ hasText: 'Content service is not configured.' }).waitFor();
      assert.deepEqual(requests, [], 'An unconfigured page does not request content');
      await page.close();
      console.log('Pages and cross-origin API: search, citations, static readers and legacy bookmarks passed');
    });
  } finally {
    await new Promise((resolve, reject) => site.close((error) => (error ? reject(error) : resolve())));
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
