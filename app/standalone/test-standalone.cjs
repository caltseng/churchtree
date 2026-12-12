const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const createServer = require('../scripts/test-server.cjs');
const pink = require('../../static/standalone/pink/foundation-content.js');

async function assertPinkStyles(page) {
  const styles = await page
    .locator('link[rel=stylesheet]')
    .evaluateAll((links) => links.map((link) => [new URL(link.href).pathname, Boolean(link.sheet)]));
  assert.deepEqual(styles, [['/pink/pink.css', true]]);
}

async function run() {
  const site = process.argv[2] ? null : createServer(path.resolve(__dirname, '../../dist'));
  let browser;
  try {
    if (site) await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
    const base = process.argv[2] || `http://127.0.0.1:${site.address().port}`;
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }), headless: true });
    const errors = [];
    for (const [width, height] of [
      [1440, 1000],
      [390, 844],
      [844, 390],
      [320, 740],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: width < 1000,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => {
        if (response.url().startsWith(base) && response.status() >= 400)
          errors.push(`${response.status()} ${response.url()}`);
      });
      for (const route of ['/pink/', '/missions/']) {
        const response = await page.goto(base + route);
        assert.equal(response.status(), 200, route);
        assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow');
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `https://main-branch.com${route}`);
        await page.evaluate(async () => {
          await Promise.all(
            [...document.images]
              .filter((image) => image.getAttribute('src'))
              .map((image) => {
                image.loading = 'eager';
                return image.decode();
              }),
          );
        });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + ' overflow');
        if (route === '/pink/') {
          await assertPinkStyles(page);
          assert.equal(await page.locator('.prototype-bar').count(), 0);
          assert.equal(await page.locator('.hero-slide').count(), 5);
          const screenshots = path.resolve(__dirname, '../../.tmp/browser-check');
          fs.mkdirSync(screenshots, { recursive: true });
          await page
            .locator('.future-explorer')
            .screenshot({ path: path.join(screenshots, `pink-flower-${width}.png`) });
          assert.equal(
            new URL(await page.locator('.brand-logo img').first().getAttribute('src'), base + route).pathname,
            '/pink/pink-logo.png',
          );
          for (const [key, id] of Object.entries({
            social: 'socialization',
            education: 'education',
            health: 'health-hygiene',
            life: 'life-skills',
            community: 'community-service',
          })) {
            await page.locator(`[data-program="${key}"]`).click();
            assert.equal(await page.locator(`[data-program="${key}"]`).getAttribute('aria-pressed'), 'true');
            assert.equal(await page.locator('#program-copy').textContent(), pink.pages[id].sections[0].paragraphs[0]);
          }
          await page.locator('[data-program=social]').focus();
          await page.keyboard.press('ArrowRight');
          assert.equal(await page.locator('[data-program=education]').getAttribute('aria-pressed'), 'true');
          await page.locator('[data-slide-next]').click();
          assert.match(await page.locator('#hero-slide-position').textContent(), /02 \/ 05/);
          await page.locator('[data-slide-previous]').focus();
          await page.keyboard.press('End');
          assert.match(await page.locator('#hero-slide-position').textContent(), /05 \/ 05/);
          const homeLinks = await page.locator('a').evaluateAll((links) => links.map((link) => link.href));
          assert(homeLinks.every((url) => !/playground\.html|futures\.html/.test(url)));
          await page.goto(base + '/pink/explore.html#about/founder');
          await page.locator('[id="about/founder"]').waitFor();
          await assertPinkStyles(page);
          assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow');
          assert.match(await page.locator('[id="about/founder"]').textContent(), /Bob Faber/);
          assert.match(await page.locator('[id="about/founder"] p').first().textContent(), /^I\b/);
          assert.equal(
            new URL(await page.locator('.reader-breadcrumb a').first().getAttribute('href'), page.url()).pathname,
            '/pink/',
          );
          for (const id of [...Object.keys(pink.pages), ...pink.news.map((item) => item.id)]) {
            await page.goto(base + '/pink/explore.html#' + id);
            await page.locator('#reader-title').waitFor();
            assert.equal(
              await page.locator('#reader-title').textContent(),
              (pink.pages[id] || pink.news.find((item) => item.id === id)).title,
            );
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${id} overflow`);
          }
        } else {
          assert.equal(await page.locator('.chapter').count(), 6);
          await page.locator('.country-choices:not([hidden])').waitFor();
          if (width <= 680) await page.locator('#scene-next').click();
          else await page.locator('.scene-nav a[href="#kingdom"]').click();
          await page.waitForFunction(
            () => document.querySelector('.scene-nav [aria-current=location]')?.hash === '#kingdom',
          );
          await page.locator('.scene-nav a[href="#skills"]').click();
          await page.getByRole('button', { name: 'Bulgaria', exact: true }).click();
          assert.equal(
            await page.getByRole('button', { name: 'Bulgaria', exact: true }).getAttribute('aria-expanded'),
            'true',
          );
          assert(await page.locator('#country-bulgaria').isVisible());
          await page.goto(base + '/missions/?view=storybook');
          await page.waitForFunction(() => !document.body.classList.contains('world'));
          assert(!(await page.locator('body').evaluate((body) => body.classList.contains('world'))));
          const profileLinks = await page
            .locator('a[href*="profile/"]')
            .evaluateAll((links) => links.map((link) => link.href));
          assert(
            profileLinks.length > 0 && profileLinks.every((url) => url.startsWith('https://calebtseng.com/profile/')),
          );
          assert(
            await page
              .locator('#connect')
              .textContent()
              .then((text) => text.includes('prayers')),
          );
        }
      }
      const folder = path.resolve(__dirname, '../../.tmp/browser-check');
      fs.mkdirSync(folder, { recursive: true });
      await page.screenshot({ path: path.join(folder, `missions-${width}.png`) });
      await context.close();
      console.log(
        `${base}: Pink flower/slideshow, 24 readers and missions navigation/views at ${width}x${height} passed.`,
      );
    }
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
    await page.goto(base + '/pink/');
    assert.equal(await page.locator('[data-slideshow-toggle]').getAttribute('aria-label'), 'Play photo slideshow');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await page.mouse.move(0, 0);
    await page.waitForFunction(
      () => !document.querySelector('#hero-slide-position').textContent.startsWith('01'),
      null,
      { timeout: 12000 },
    );
    await page.goto(base + '/');
    assert.equal(await page.locator('a[href*="/pink"],a[href*="/missions"]').count(), 0);
    for (const file of ['sitemap.xml', 'sitemap_index.xml', 'search.json']) {
      const response = await page.request.get(base + '/' + file);
      if (response.ok()) assert(!/\/pink\/|\/missions\//.test(await response.text()), file + ' discovery leak');
    }
    await page.close();
    assert.deepEqual(errors, [], 'No script errors or failed same-origin assets');
  } finally {
    await browser?.close();
    if (site) await new Promise((resolve, reject) => site.close((error) => (error ? reject(error) : resolve())));
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
