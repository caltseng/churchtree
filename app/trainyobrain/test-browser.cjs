// Focused checks that the published TrainYoBrain build loads inside the Main Branch header.
// Game logic and detailed play are tested in caltseng/trainyobrain.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const createServer = require('../scripts/test-server.cjs');

const games = [
  ['GridSum', 'grid-sum'],
  ['Ten Frame', 'ten-frame'],
  ['Number Bonds', 'number-bonds'],
  ['Quicksum', 'quicksum'],
];
const headerColor = 'rgb(25, 14, 37)';
const gameColor = 'rgb(255, 248, 255)';

async function assertFits(page) {
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'page overflows horizontally',
  );
}

async function assertMeta(page, title) {
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.getByRole('link', { name: 'Main Branch home' }).count(), 1);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://main-branch.com/trainyobrain/');
  assert.equal(await page.locator('meta[property="og:title"]').getAttribute('content'), title);
  assert.match(
    await page.locator('meta[property="og:image"]').getAttribute('content'),
    /^https:\/\/main-branch\.com\/assets\/link-previews\/trainyobrain\.jpg/,
  );
}

async function assertBrandIcons(page) {
  const asset = async (rel, mimeType) => {
    const url = new URL(await page.locator(`link[rel="${rel}"]`).first().getAttribute('href'), page.url());
    assert(url.pathname.startsWith('/trainyobrain/brand/'), `${rel} must be scoped to TrainYoBrain`);
    const response = await page.request.get(url.href);
    assert(response.ok(), `${rel}: ${response.status()}`);
    assert(response.headers()['content-type']?.startsWith(mimeType), `${rel} must serve ${mimeType}`);
    return response;
  };
  await asset('icon', 'image/svg+xml');
  await asset('apple-touch-icon', 'image/png');
  const manifest = await (await asset('manifest', 'application/json')).json();
  assert(manifest.icons.length > 0, 'the home-screen manifest lists an icon');
}

// Every site theme keeps TrainYoBrain's own header and game palette.
async function assertThemes(page) {
  const colors = await page.evaluate(() => {
    const root = document.documentElement;
    const original = root.dataset.theme;
    const result = ['parchment', 'slate', 'ink'].map((theme) => {
      root.dataset.theme = theme;
      return {
        theme,
        header: getComputedStyle(document.querySelector('.page-header')).backgroundColor,
        game: getComputedStyle(document.querySelector('.game')).color,
      };
    });
    if (original === undefined) delete root.dataset.theme;
    else root.dataset.theme = original;
    return result;
  });
  for (const { theme, header, game } of colors) {
    assert.equal(header, headerColor, `TrainYoBrain header keeps its palette under the ${theme} theme`);
    assert.equal(game, gameColor, `TrainYoBrain keeps its own palette under the ${theme} theme`);
  }
}

async function check(browser, base, { width, height, touch }, screenshots) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  const home = new URL('/trainyobrain/', base).href;
  assert.equal((await page.goto(home)).status(), 200);
  await page.locator('.training-home').waitFor();
  await page.getByRole('heading', { level: 1, name: 'TrainYoBrain', exact: true }).waitFor();
  assert.equal(await page.title(), 'TrainYoBrain · Main Branch');
  await assertMeta(page, 'TrainYoBrain');
  await assertThemes(page);
  await assertFits(page);
  if (!touch) {
    await assertBrandIcons(page);
    await page.keyboard.press('Tab');
    assert(await page.getByRole('link', { name: 'Skip to game' }).evaluate((link) => link.matches(':focus')));
    await page.keyboard.press('Enter');
    assert(await page.getByRole('main').evaluate((main) => main.matches(':focus')));
  }
  await page.screenshot({ path: path.join(screenshots, `trainyobrain-home-${width}.png`) });
  const headerHeight = await page.locator('.page-header').evaluate((el) => el.getBoundingClientRect().height);

  // The header and its Games menu stay the same in the lobby and every game.
  const verifyHeader = async (slug) => {
    assert.equal(await page.locator('.page-header').evaluate((el) => el.getBoundingClientRect().height), headerHeight);
    assert.equal(await page.locator('.page-toolbar:visible').count(), 0);
    const toggle = page.getByRole('button', { name: 'Games', exact: true });
    await toggle.focus();
    await page.keyboard.press('Enter');
    assert.equal(
      await page.locator('.game-nav [aria-current=page]').getAttribute('href'),
      slug ? `?game=${slug}` : './',
    );
    assert.equal(await page.locator('.game-nav a:visible').count(), 5);
    await assertFits(page);
    await page.keyboard.press('Escape');
  };
  await verifyHeader();

  for (const [name, slug] of games) {
    await page.goto(`${home}?game=${slug}`);
    await page.getByRole('heading', { name: `TrainYoBrain · ${name}`, exact: true }).waitFor();
    await page.locator('.play-area').waitFor();
    assert.match(await page.title(), new RegExp(`^${name} · TrainYoBrain`));
    await assertMeta(page, `${name} · TrainYoBrain`);
    await verifyHeader(slug);
    await assertThemes(page);
    await page.screenshot({ path: path.join(screenshots, `trainyobrain-${slug}-${width}.png`) });

    await page.goto(home);
    const choice = page.getByRole('radio', { name, exact: true });
    await choice.check({ force: true });
    await page.getByRole('button', { name: "Let's play", exact: true }).click();
    await page.locator('.play-area').waitFor();
    await verifyHeader(slug);
  }
  assert.deepEqual(errors, [], `browser errors at ${width}×${height}`);
  await context.close();
}

// The release's own development header, restored on the built page: its Games menu opens below the toggle.
async function checkStandaloneGamesToggle(browser, base) {
  const source = fs.readFileSync(path.resolve(__dirname, '../../.tmp/trainyobrain/build/index.html'), 'utf8');
  const header = source.match(/<header id="standalone-header">[\s\S]*?<\/header>/)?.[0];
  assert(header, 'standalone header missing from the TrainYoBrain release');
  const url = new URL('/trainyobrain/?game=number-bonds', base).href;
  for (const width of [320, 390, 1440]) {
    const hasTouch = width < 500;
    const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch });
    try {
      await page.route(url, async (route) => {
        const response = await route.fetch();
        const html = await response.text();
        const body = html.replace(/<header class="page-header">[\s\S]*?<\/header>/, () => header);
        assert.notEqual(body, html, 'site header missing from built TrainYoBrain page');
        await route.fulfill({ response, body });
      });
      await page.goto(url);
      const toggle = page.getByRole('button', { name: 'Games', exact: true });
      const nav = page.getByRole('navigation', { name: 'Direct game links' });
      await page.getByRole('heading', { name: /TrainYoBrain.*Number Bonds/, level: 1 }).waitFor();
      const activate = () => (hasTouch ? toggle.tap({ timeout: 5000 }) : toggle.click({ timeout: 5000 }));
      await activate();
      await nav.waitFor();
      const [buttonBox, navBox] = await Promise.all([toggle.boundingBox(), nav.boundingBox()]);
      assert(navBox.y >= buttonBox.y + buttonBox.height, `menu overlaps Games at ${width}px`);
      await activate();
      await nav.waitFor({ state: 'hidden' });
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await assertFits(page);
    } finally {
      await page.close();
    }
  }
}

async function run() {
  const siteUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  const site = siteUrl ? null : createServer(path.resolve(__dirname, '../../dist'));
  let browser;
  try {
    if (site) await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
    const base = siteUrl || `http://127.0.0.1:${site.address().port}`;
    const record = await (await fetch(new URL('/trainyobrain/release.json', base))).json();
    assert.match(record.commit, /^[0-9a-f]{40}$/, 'the deployed TrainYoBrain commit is recorded');
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({
      ...(channel === 'chromium' ? {} : { channel }),
      ignoreDefaultArgs: ['--hide-scrollbars'],
      args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
    });
    const screenshots = path.resolve(__dirname, '../../.tmp/browser-check');
    fs.mkdirSync(screenshots, { recursive: true });
    for (const viewport of [
      { width: 1440, height: 900, touch: false },
      { width: 390, height: 844, touch: true },
    ])
      await check(browser, base, viewport, screenshots);
    if (site) await checkStandaloneGamesToggle(browser, base);
    console.log(`TrainYoBrain ${record.commit} loads, starts every game and keeps its header (${base}).`);
  } finally {
    if (browser) await browser.close();
    if (site) site.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
