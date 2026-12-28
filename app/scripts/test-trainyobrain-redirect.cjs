const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const createServer = require('./test-server.cjs');

const standalone = 'https://trainyobrain.com/';
const origin = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
const live = Boolean(origin) || process.argv.includes('--live-target');

async function run() {
  const server = origin ? null : createServer(path.resolve(__dirname, '../../dist'));
  let browser;
  try {
    if (server) await once(server.listen(0, '127.0.0.1'), 'listening');
    const base = origin || `http://127.0.0.1:${server.address().port}`;
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch(channel === 'chromium' ? {} : { channel });

    const page = await browser.newPage();
    await page.goto(base);
    assert.equal(await page.getByRole('link', { name: /TrainYoBrain/ }).getAttribute('href'), standalone);
    assert.equal((await page.request.get(new URL('/trainyobrain/release.json', base).href)).status(), 404);
    if (!live) await page.route(`${standalone}**`, (route) => route.fulfill({ body: 'Standalone destination' }));

    for (const [entry, suffix, heading] of [
      ['/trainyobrain/', '', null],
      ['/trainyobrain/?game=grid-sum&ref=old%20bookmark#play', '?game=grid-sum&ref=old%20bookmark#play', /GridSum/],
      ['/trainyobrain/index.html?view=stats', '?view=stats', 'Arcade Stats'],
    ]) {
      await page.goto(new URL(entry, base).href);
      await page.waitForURL(standalone + suffix);
      if (live && !suffix) {
        const lobby = page.locator('.training-home');
        const skip = page.getByRole('button', { name: 'Skip for now' });
        await lobby.or(skip).waitFor();
        if (await skip.isVisible()) await skip.click();
        await lobby.waitFor();
      }
      if (live && heading) await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    }
    if (live) {
      await page.goto(standalone);
      const games = await page
        .locator('#standalone-header a[href^="?game="]')
        .evaluateAll((links) =>
          links.map((link) => [link.href, link.getAttribute('aria-label') ?? link.textContent.trim()]),
        );
      assert(
        games.some(([href]) => href === `${standalone}?game=grid-sum`),
        'the GridSum deep link is present',
      );
      for (const [href, name] of games) {
        assert.equal((await page.goto(href)).status(), 200);
        await page.getByRole('heading', { level: 1, name: `TrainYoBrain · ${name}`, exact: true }).waitFor();
        await page.getByRole('button', { name: 'Quit', exact: true }).waitFor();
      }
      console.log(`Started ${games.length} standalone games.`);
    }

    const noScript = await browser.newPage({ javaScriptEnabled: false });
    // A 204 leaves the fallback document visible after Chromium follows the refresh.
    await noScript.route(standalone, (route) => route.fulfill({ status: 204 }));
    const refreshed = noScript.waitForRequest(standalone);
    await noScript.goto(new URL('/trainyobrain/', base).href);
    assert((await refreshed).isNavigationRequest());
    assert.equal(
      await noScript.getByRole('link', { name: 'Play at trainyobrain.com' }).getAttribute('href'),
      standalone,
    );
    assert.equal(await noScript.locator('meta[http-equiv=refresh]').getAttribute('content'), `0;url=${standalone}`);
    console.log(`TrainYoBrain redirects and fallback pass (${base}).`);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
