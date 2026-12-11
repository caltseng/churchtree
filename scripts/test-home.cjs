const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('./browser-test.cjs');
const { pages, countryHistories, westminsterDocuments } = require('../site.config.json');
const root = path.resolve(__dirname, '../dist');
const output = path.resolve(__dirname, '../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

browserTest(root, async ({ browser, base }) => {
  for (const size of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 568, height: 320 },
  ]) {
    const touch = size.width < 900;
    const context = await browser.newContext({
      viewport: size,
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'no-preference',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('.toy:not(.measuring)');
    assert.equal(await cards.count(), pages.length);
    assert.equal((await page.locator('h1').innerText()).replace(/\s+/g, ' '), 'Faith has a lot of rabbit trails.');
    assert.equal(await page.locator('.home-footer a').getAttribute('href'), 'https://calebtseng.com/');
    assert.doesNotMatch(
      await page.locator('body').innerText(),
      /Hover a card|Drag its top edge|Pause motion|Not a published|prototype|oh, this looks interesting/i,
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(
      await cards.evaluateAll((elements) => elements.every((el) => el.style.getPropertyValue('--rot') !== '0deg')),
      'The default board is scattered, not a tidy grid',
    );
    await page.screenshot({
      path: path.join(output, `rabbit-trails-scattered-${size.width}x${size.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    const destinations = await cards
      .locator('.toy-action')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    assert.deepEqual(destinations.sort(), pages.map((entry) => entry.path).sort());
    const sublinks = await cards
      .locator('.toy-links a')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    assert.deepEqual(sublinks.sort(), [...countryHistories, ...westminsterDocuments].map((entry) => entry.path).sort());
    const boundsFit = () =>
      page.evaluate(() => {
        const board = document.querySelector('.sandbox').getBoundingClientRect();
        return [...document.querySelectorAll('.toy')].every((card) => {
          const box = card.getBoundingClientRect();
          return (
            box.left >= board.left && box.top >= board.top && box.right <= board.right && box.bottom <= board.bottom
          );
        });
      });
    await page.getByRole('button', { name: /A little tidier/ }).click();
    await page.waitForTimeout(600);
    assert(await boundsFit(), 'Tidy cards fit within the board');
    const tidy = await cards.evaluateAll((elements) => elements.map((card) => card.style.getPropertyValue('--x')));
    await page.getByRole('button', { name: /Mix it up/ }).click();
    await page.waitForTimeout(600);
    assert.notDeepEqual(
      await cards.evaluateAll((elements) => elements.map((card) => card.style.getPropertyValue('--x'))),
      tidy,
    );
    assert(await boundsFit(), 'Scattered cards fit within the board');
    for (let i = 0; i < pages.length; i++) {
      const card = cards.nth(i);
      const trigger = card.locator('.toy-trigger');
      if (touch) await trigger.tap();
      else await trigger.hover();
      await page.waitForTimeout(650);
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.locator('.toy.is-expanded').count(), 1);
      assert.equal(await page.locator('dialog[open]').count(), 0, 'Explorations never open a dialog');
      assert(await boundsFit(), 'Expanded card remains inside board');
      assert(await card.locator('.toy-action').isVisible());
      assert(
        await card
          .locator('.art *')
          .evaluateAll((elements) => elements.some((el) => getComputedStyle(el).animationName !== 'none')),
        'Each expanded illustration animates when reduced motion is not requested',
      );
      await trigger.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      assert(await trigger.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'));
      await page.keyboard.press('Tab');
      assert(await card.evaluate((el) => el.contains(document.activeElement)), 'Tab reaches inline destinations');
      await page.keyboard.press('Escape');
      assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
      assert(await trigger.evaluate((el) => el === document.activeElement));
      await trigger.press('Enter');
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true', 'Keyboard reopens after Escape');
      await card.locator('.toy-close').click();
      assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    }
    await page.getByRole('button', { name: /Pick something for me/ }).click();
    await page.waitForTimeout(650);
    assert.equal(await page.locator('.toy.is-expanded').count(), 1);
    assert(await boundsFit());
    await page.locator('h1').click();
    assert.equal(await page.locator('.toy.is-expanded').count(), 0, 'Outside pointer closes the card');
    await page.getByRole('button', { name: /A little tidier/ }).click();
    await page.waitForTimeout(600);
    const first = cards.first();
    await first.locator('.toy-top').scrollIntoViewIfNeeded();
    const grip = await first.locator('.toy-top').boundingBox();
    const before = await first.evaluate((el) => el.style.getPropertyValue('--x'));
    await page.mouse.move(grip.x + 30, grip.y + grip.height / 2);
    await page.mouse.down();
    assert(await first.evaluate((el) => el.classList.contains('dragging')), 'Top edge captures the drag');
    await page.mouse.move(grip.x + 55, grip.y + grip.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
    assert.notEqual(
      await first.evaluate((el) => el.style.getPropertyValue('--x')),
      before,
      'Top-edge dragging changes the card position',
    );
    assert(await boundsFit(), 'Dragged cards stay inside the board');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await first.locator('.toy-trigger').focus();
    assert.equal(await first.evaluate((el) => getComputedStyle(el).transitionDuration), '0s');
    assert(
      await first
        .locator('.art *')
        .evaluateAll((elements) => elements.every((el) => getComputedStyle(el).animationName === 'none')),
    );
    await page.setViewportSize({ width: size.height, height: size.width });
    await page.waitForTimeout(100);
    await first.locator('.toy-trigger').press('Enter');
    assert(await boundsFit(), 'Resize relayout keeps inline details inside board');
    await page.setViewportSize(size);
    await page.getByRole('button', { name: /A little tidier/ }).click();
    await page.screenshot({
      path: path.join(output, `rabbit-trails-${size.width}x${size.height}.png`),
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Rabbit trails ${size.width}x${size.height}: passed`);
  }
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const fallback = await noScript.newPage();
  await fallback.goto(base);
  assert.equal(await fallback.locator('.home-fallback a:visible').count(), pages.length);
  assert.equal(await fallback.locator('#surprise:visible').count(), 0);
  await noScript.close();
  console.log('Rabbit trails: hover, keyboard, touch, drag, layouts, links, reduced motion and no-JS fallback pass.');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
