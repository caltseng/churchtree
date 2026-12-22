const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const createServer = require('../scripts/test-server.cjs');
const { findCombination } = require('../../trainyobrain/make-10/src/board.ts');

async function assertFits(page) {
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'page overflows horizontally',
  );
}

async function play(page) {
  const board = page.getByRole('group', { name: 'Number board' });
  const tile = (index) => board.locator(`[data-tile="${index}"]`);
  const initial = await board.getByRole('button').allTextContents();
  assert.equal(initial.length, 16);
  const stale = await page.context().newPage();
  await stale.goto(page.url());
  await stale.getByText('Pick tiles to make 10', { exact: true }).waitFor();
  await page.bringToFront();
  const timer = page.getByRole('timer');
  assert.equal(await timer.textContent(), '0:00', 'practice shows the clock before the first move');
  await tile(0).focus();
  await page.keyboard.press('ArrowRight');
  assert(await tile(1).evaluate((element) => element === document.activeElement));
  await page.keyboard.press('Space');
  assert.equal(await tile(1).getAttribute('aria-pressed'), 'true');
  await timer.filter({ hasNotText: /^0:00$/ }).waitFor();
  await page.getByRole('button', { name: 'Clear' }).click();
  assert.equal(await tile(1).getAttribute('aria-pressed'), 'false');

  await page.getByRole('button', { name: 'Hint' }).click();
  const hinted = board.locator('[data-hinted=true]');
  const hint = await hinted.evaluateAll((elements) => elements.map((element) => Number(element.dataset.tile)));
  assert.equal(
    hint.reduce((total, index) => total + Number(initial[index]), 0),
    10,
  );
  const survivor = initial.findIndex((_, index) => !hint.includes(index));
  const before = await tile(survivor).boundingBox();
  for (const index of hint) await tile(index).click();
  assert.equal(await board.locator('.slot').count(), hint.length);
  assert.deepEqual(await tile(survivor).boundingBox(), before, 'a remaining tile moved');
  assert.equal(await page.locator('.token').count(), 1);
  assert.equal(await page.locator('.bank strong').textContent(), '10');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual(await board.getByRole('button').allTextContents(), initial);

  const remaining = initial.map(Number);
  let groups = 0;
  for (let group; (group = findCombination(remaining, 10)); groups++) {
    for (const index of group) {
      const focused = () => tile(index).evaluate((element) => element === document.activeElement);
      for (let step = 0; step < remaining.length && !(await focused()); step++) {
        await page.keyboard.press('ArrowRight');
      }
      assert(await focused(), `tile ${index} is unreachable by keyboard`);
      await page.keyboard.press('Space');
      remaining[index] = null;
    }
  }
  const leftover = remaining.reduce((total, value) => total + (value ?? 0), 0);
  const input = page.getByRole('textbox', { name: 'Add the leftover tiles' });
  assert(await input.evaluate((element) => element === document.activeElement), 'leftover entry is not focused');
  await input.fill(String(leftover + 1));
  await input.press('Enter');
  await page.getByText('Not quite. Try adding again.').waitFor();
  await input.fill(String(leftover));
  await input.press('Enter');
  const final = page.getByRole('textbox', { name: 'What is the grand total?' });
  assert.equal(await final.inputValue(), '');
  await final.fill(String(groups * 10 + leftover));
  await final.press('Enter');
  await page.getByText(/Board solved in \d+:\d{2}.*Personal best.*Final answer took/).waitFor();
  assert.equal(await page.locator('.confetti').count(), 1);
  assert.equal(await page.locator('.token').count(), groups);
  assert.equal(await page.locator('.bank strong').textContent(), String(groups * 10));

  await stale.getByRole('button', { name: 'New game' }).click();
  await stale.getByText('Game settings', { exact: true }).click();
  await stale.getByLabel('Play style').selectOption('timed');
  await stale.getByLabel('Sound effects').check();
  await stale.close();
  await page.reload();
  await page.getByText('Game settings', { exact: true }).click();
  assert.equal(await page.getByLabel('Play style').inputValue(), 'timed');
  assert.equal(await page.getByLabel('Sound effects').isChecked(), true);
  await page.getByText(/Beat your best:/).waitFor();
  await page.getByText('My records', { exact: true }).click();
  assert.equal(
    await page.getByText('Boards solved', { exact: true }).locator('xpath=following-sibling::dd').textContent(),
    '1',
  );
  const best = page.getByText('Fastest grand-total answer', { exact: true }).locator('xpath=following-sibling::dd');
  assert.match(await best.textContent(), /^\d+\.\ds$/);
}

async function playTenFrame(page, touch, screenshots, width) {
  const games = page.getByRole('navigation', { name: 'TrainYoBrain games' });
  const tenFrame = games.getByRole('link', { name: 'Ten Frame' });
  if (touch) await tenFrame.tap();
  else await tenFrame.click();
  await page.getByRole('heading', { name: 'TrainYoBrain · Ten Frame', exact: true }).waitFor();
  assert.equal(await tenFrame.getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('h1').count(), 1);
  const start = page.getByRole('button', { name: 'Start', exact: true });
  if (touch) await start.tap();
  else {
    await start.focus();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
  }
  const frame = page.locator('.dot-frame');
  const count = () => frame.locator('.frame-dot:not(.missing)').count();
  const answers = page.getByRole('group', { name: 'Number choices' });
  const choices = answers.getByRole('button');
  assert.equal(await frame.locator('.frame-cell').count(), 10);
  assert.equal(await frame.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length), 5);
  assert.deepEqual(
    await choices.allTextContents(),
    Array.from({ length: 11 }, (_, i) => String(i)),
  );
  assert(await choices.first().evaluate((element) => element.matches(':focus')));
  const next = page.getByRole('button', { name: 'Next frame' });
  assert(await next.isDisabled());
  const status = page.locator('.frame-feedback');
  assert.equal(await status.textContent(), '', 'holding Enter must not submit an answer');
  const initial = await count();
  const choice = (number) => answers.getByRole('button', { name: String(number), exact: true });
  await assertFits(page);
  for (const button of await choices.all()) {
    const box = await button.boundingBox();
    assert(box.width >= 44 && box.height >= 44, 'Ten Frame choices must retain 44px touch targets');
    assert(box.y + box.height <= page.viewportSize().height, 'choices should fit without scrolling');
  }
  await page.screenshot({ path: path.join(screenshots, `ten-frame-${width}.png`) });

  const wrong = (initial + 1) % 11;
  const key = (number) => (number === 10 ? 't' : String(number));
  if (touch) await choice(wrong).tap();
  else await page.keyboard.press(key(wrong));
  assert.match(await status.textContent(), /Not quite/);
  assert.equal(await count(), initial, 'a wrong answer keeps the same frame');
  if (touch) await choice(initial).tap();
  else await page.keyboard.press(key(initial));
  assert.match(await status.textContent(), /\d+\.\ds/);
  assert.match(await status.textContent(), new RegExp(`${initial} \\+ ${10 - initial} = 10`));
  assert.equal(await frame.locator('.frame-dot.missing').count(), 10 - initial);
  assert(await next.evaluate((element) => element.matches(':focus')));
  assert.deepEqual(await page.getByRole('region', { name: 'My best times' }).locator('dd').allTextContents(), [
    '—',
    '—',
  ]);
  await page.screenshot({ path: path.join(screenshots, `ten-frame-answer-${width}.png`) });

  if (touch) await next.tap();
  else await page.keyboard.press('Enter');
  const following = await count();
  assert.notEqual(following, initial);
  if (touch) await choice(following).tap();
  else await page.keyboard.press(key(following));
  const best = page.getByRole('region', { name: 'My best times' }).locator('dd');
  assert.equal((await best.allTextContents()).filter((value) => /^\d+\.\ds$/.test(value)).length, 1);
  await page.getByText('Game settings', { exact: true }).click();
  await page.getByLabel('Frame layout').selectOption('scattered');
  const recorded = await best.allTextContents();
  await page.reload();
  await best.nth(1).waitFor();
  assert.deepEqual(await best.allTextContents(), recorded);
  await page.getByText('Game settings', { exact: true }).click();
  assert.equal(await page.getByLabel('Frame layout').inputValue(), 'scattered');
  await games.getByRole('link', { name: 'Make 10!' }).click();
  await page.getByRole('heading', { name: 'TrainYoBrain · Make 10!', exact: true }).waitFor();
}

async function run() {
  const site = process.argv[2] ? null : createServer(path.resolve(__dirname, '../../dist'));
  let browser;
  try {
    if (site) await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
    const base = process.argv[2] || `http://127.0.0.1:${site.address().port}`;
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }) });
    const screenshots = path.resolve(__dirname, '../../.tmp/browser-check');
    fs.mkdirSync(screenshots, { recursive: true });

    for (const [width, height, scale, touch] of [
      [1440, 900, 1, false],
      [1227, 870, 1.5, false],
      [390, 844, 1, true],
      [320, 740, 1, true],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        hasTouch: touch,
        reducedMotion: touch ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      if (width === 1440)
        await page.addInitScript(() => {
          let seed = 15;
          Math.random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 2 ** 32;
          };
        });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
      });
      assert.equal((await page.goto(new URL('/trainyobrain/', base).href)).status(), 200);
      await page.getByRole('heading', { name: 'TrainYoBrain · Make 10!', exact: true }).waitFor();
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.getByRole('link', { name: 'Main Branch home' }).count(), 1);
      await page.getByText('Pick tiles to make 10', { exact: true }).waitFor();
      await assertFits(page);
      await page.screenshot({ path: path.join(screenshots, `make-10-${width}.png`) });

      if (width === 1440) {
        await page.keyboard.press('Tab');
        assert(await page.getByRole('link', { name: 'Skip to game' }).evaluate((link) => link.matches(':focus')));
        await page.keyboard.press('Enter');
        assert(await page.getByRole('main').evaluate((main) => main.matches(':focus')));
        await play(page);
      }
      if (touch) {
        const tiles = page.locator('[data-tile]');
        await tiles.first().tap();
        assert.equal(await tiles.first().getAttribute('aria-pressed'), 'true');
        assert.equal(await tiles.first().evaluate((element) => getComputedStyle(element).transitionDuration), '0s');
        await page.getByText('Game settings', { exact: true }).tap();
        await page.getByLabel('Difficulty').selectOption('hard');
        assert.equal(await tiles.count(), 36);
        for (const tile of await tiles.all()) {
          const box = await tile.boundingBox();
          assert(box.width >= 44 && box.height >= 44, 'Hard tiles must retain 44px touch targets');
        }
        await assertFits(page);
      }
      await playTenFrame(page, touch, screenshots, width);
      assert.deepEqual(errors, [], `browser errors at ${width}×${height}`);
      await context.close();
    }
    console.log(`TrainYoBrain browser play passed on desktop and phone (${base}).`);
  } finally {
    if (browser) await browser.close();
    if (site) site.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
