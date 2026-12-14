'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');

const root = path.resolve(__dirname, '../..', process.env.CHURCHTREE_TEST_ROOT || 'dist');

browserTest(
  root,
  async ({ browser, base }) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => {
      const fetch = window.fetch;
      window.searchFetches = [];
      window.fetch = (url, options) => {
        if (new URL(url, location.href).pathname.endsWith('/search')) window.searchFetches.push(url);
        return fetch(url, options);
      };
    });
    const requests = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request);
    });
    await page.goto(base + '/church-history/');
    await page.locator('#graph .node').first().waitFor();
    assert.equal(requests.length, 0, 'Initial graph does not load profile or search records');
    assert(
      await page.evaluate(() =>
        CHURCHTREE_DATA.nodes.every((node) => !('formation_narrative' in node) && !('citations' in node)),
      ),
    );
    const searchToggle = page.getByRole('button', { name: 'Search church history' });
    const input = page.locator('#search');
    const searchStatus = page.locator('#search-status');
    const searchFetchCount = () => page.evaluate(() => window.searchFetches.length);
    await searchToggle.click();
    await input.evaluate((element) => {
      for (const char of 'Presbyterian') {
        element.value += char;
        element.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await page.locator('#results button').first().waitFor();
    const firstSearches = await searchFetchCount();
    assert(firstSearches > 0 && firstSearches <= 2, `12 keystrokes issued ${firstSearches} search fetches`);
    const firstStatus = await searchStatus.textContent();
    await searchToggle.click();
    await searchToggle.click();
    await page.locator('#results button').first().waitFor();
    assert.equal(await searchStatus.textContent(), firstStatus);
    assert.equal(await searchFetchCount(), firstSearches, 'Repeating a query on the same release uses page memory');

    const searchRoute = /\/api\/v1\/[^/]+\/search$/;
    await page.route(searchRoute, (route) => route.fulfill({ status: 503 }));
    await input.fill('PCA');
    await page.getByText('Search unavailable.', { exact: true }).waitFor();
    await page.unroute(searchRoute);
    await input.fill('pca ');
    await page.getByRole('button', { name: /^PCA ·/ }).click();
    await page.locator('#ancestry').waitFor();
    assert(await page.locator('#details .source a').count(), 'A fetched profile retains linked evidence');
    const search = requests.find((request) => new URL(request.url()).pathname.endsWith('/search'));
    assert(search);
    assert.equal(search.method(), 'POST');
    assert.equal(new URL(search.url()).search, '', 'Search terms are not put in the URL');

    await page.route(/\/nodes\/pcus$/, (route) => route.fulfill({ status: 503, body: 'Unavailable' }));
    await page.evaluate(() => CHURCHTREE_TIMELINE.reveal('pcus'));
    await page.locator('#graph .node[data-id="pcus"]').click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').innerText(), /Unable to load details/);
    await page.unroute(/\/nodes\/pcus$/);
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.locator('#ancestry').waitFor();
    assert.match(await page.locator('#details h2').innerText(), /Presbyterian/);

    await page.route(/\/nodes\/pca$/, (route) => route.fulfill({ status: 409, body: 'Stale release' }));
    await page.evaluate(() => CHURCHTREE_TIMELINE.reveal('pca'));
    await page.locator('#graph .node[data-id="pca"]').click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').innerText(), /Reload the page/);
    await page.close();

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    let releaseResponse;
    const responseAllowed = new Promise((resolve) => (releaseResponse = resolve));
    await mobile.route(/\/nodes\/pca$/, async (route) => {
      const response = await route.fetch();
      await responseAllowed;
      await route.fulfill({ response });
    });
    await mobile.goto(base + '/church-history/');
    await mobile.getByRole('button', { name: 'Search church history' }).click();
    await mobile.locator('#search').fill('PCA');
    await mobile.getByRole('button', { name: /^PCA ·/ }).click();
    const dialog = mobile.getByRole('dialog', { name: 'Historical details' });
    await dialog.waitFor();
    await mobile.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    releaseResponse();
    await mobile.locator('#ancestry').waitFor({ state: 'attached' });
    assert(!(await dialog.isVisible()), 'Late details must not reopen a dismissed dialog');
    await mobile.close();
    console.log('On-demand graph, search, evidence, retry and release mismatch: passed');
  },
  { rendererFallback: true },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
