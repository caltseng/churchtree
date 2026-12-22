const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const { settleLayout } = require('../scripts/browser-state.cjs');
const { pages, countryHistories, westminsterDocuments } = require('../../site.config.json');
const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

async function checkMobileSizing(page) {
  const undersized = await page.evaluate(() => {
    const visible = (element) =>
      element.getClientRects().length && !element.closest('[aria-hidden="true"], .visually-hidden');
    const targets = [...document.querySelectorAll('a[href], button, .toy-top, .theme-option')]
      .filter(visible)
      .filter((element) => element.offsetWidth < 32 || element.offsetHeight < 32)
      .map((element) => `${element.textContent.trim()} (${element.offsetWidth}x${element.offsetHeight})`);
    const text = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (node.textContent.trim() && visible(element)) {
        const size = parseFloat(getComputedStyle(element).fontSize);
        if (size < 11) text.push(`${node.textContent.trim()} (${size}px)`);
      }
    }
    return { targets, text };
  });
  assert.deepEqual(undersized, { targets: [], text: [] });
}

async function openingSample(page) {
  return page.evaluate(async () => {
    const card = document.querySelector('.toy[data-id="global-church"]');
    const trigger = card.querySelector('.toy-trigger');
    const details = card.querySelector('.toy-details');
    const transitions = [];
    let clones = 0;
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) if (node instanceof Element && node.matches('.toy.measuring')) clones++;
    });
    observer.observe(document.querySelector('.sandbox'), { childList: true });
    const onEnd = (event) => {
      if (event.target === card || event.target === details)
        transitions.push({ property: event.propertyName, milliseconds: event.elapsedTime * 1000 });
    };
    card.addEventListener('transitionend', onEnd);
    trigger.click();
    const immediate = trigger.getAttribute('aria-expanded') === 'true';
    const opening = card.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSTransition);
    // Sample the reveal at a controlled point, independent of the runner's frame rate.
    for (const animation of opening) {
      animation.pause();
      animation.currentTime = 110;
    }
    const textVisibleDuringExpansion = Number(getComputedStyle(details).opacity) > 0;
    for (const animation of opening) animation.play();
    await Promise.all(opening.map((animation) => animation.finished));
    await new Promise(requestAnimationFrame);
    observer.disconnect();
    card.removeEventListener('transitionend', onEnd);
    const box = card.getBoundingClientRect();
    const board = document.querySelector('.sandbox').getBoundingClientRect();
    return {
      immediate,
      clones,
      textVisibleDuringExpansion,
      transitions,
      height: box.height,
      fits: box.left >= board.left && box.top >= board.top && box.right <= board.right && box.bottom <= board.bottom,
    };
  });
}
async function checkOpeningPerformance(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 1560, height: 1000 },
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  await page.goto(base);
  const close = async () => {
    await page.locator('.toy[data-id="global-church"] .toy-trigger').press('Escape');
    await settleLayout(page);
  };
  await settleLayout(page);
  const cold = await openingSample(page);
  assert.equal(cold.clones, 1, 'Only the uncached expanded size requires a measurement clone');
  await close();
  const warm = await openingSample(page);
  assert.equal(warm.clones, 0, 'Warmed opening inserts no measurement clones');
  assert(warm.immediate, 'Opening responds in the input handler');
  assert(warm.textVisibleDuringExpansion, 'Text is visible halfway through the 220 ms expansion');
  for (const property of ['width', 'transform', 'grid-template-rows']) {
    const completed = warm.transitions.find((transition) => transition.property === property);
    assert(completed, property + ' actually completed a browser transition');
    assert(completed.milliseconds >= 200 && completed.milliseconds <= 250, property + ' takes about 220 ms');
  }
  assert(warm.fits);
  await page.setViewportSize({ width: 1560, height: 900 });
  await settleLayout(page);
  assert.equal(
    await page.locator('.toy[data-id="global-church"] .toy-trigger').getAttribute('aria-expanded'),
    'true',
    'Height-only viewport changes do not dismiss the card or invalidate its sizes',
  );
  await close();
  const boardWidth = await page.locator('.sandbox').evaluate((element) => element.clientWidth);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settleLayout(page);
  assert.equal(await page.locator('.sandbox').evaluate((element) => element.clientWidth), boardWidth);
  const breakpoint = await openingSample(page);
  assert.equal(breakpoint.clones, 1, 'Viewport breakpoints refresh sizes even when board width is unchanged');
  assert(breakpoint.fits);
  await close();
  await page.setViewportSize({ width: 390, height: 844 });
  await settleLayout(page);
  const mobile = await openingSample(page);
  assert.equal(mobile.clones, 1, 'Mobile resizing refreshes the expanded measurement');
  assert(mobile.fits);
  await close();
  await page.evaluate(async () => {
    const font = new FontFace(
      'HomeCacheTest',
      'local("Courier New"), local("Liberation Mono"), local("DejaVu Sans Mono")',
      { sizeAdjust: '150%' },
    );
    document.fonts.add(font);
    document.documentElement.style.setProperty('--font', '"HomeCacheTest", monospace');
    await document.fonts.load('14px HomeCacheTest');
  });
  await settleLayout(page);
  const lateFont = await openingSample(page);
  assert.equal(lateFont.clones, 1, 'A real late font load invalidates the expanded measurement');
  assert.notEqual(lateFont.height, mobile.height, 'The late font exercises different card dimensions');
  assert(lateFont.fits, 'Fresh font metrics keep the expanded card bounded');
  await close();
  assert.equal((await openingSample(page)).clones, 0, 'The new font measurements are reused on warmed opening');
  console.log('Warmed opening: 220 ms transitions, text visible during expansion, zero measurement clones.');
  await context.close();
}

async function checkBranchLoop(art) {
  const { duration, draw, pop, early, drawn, repeatEarly, repeatDrawn, stationary, iterations } = await art.evaluate(
    async (svg) => {
      const animations = svg.getAnimations({ subtree: true });
      for (const animation of animations) animation.pause();
      await Promise.all(animations.map((animation) => animation.ready));
      const path = svg.querySelector('path');
      const pathAnimation = animations.find((animation) => animation.animationName === 'draw');
      const nodeAnimation = animations.find((animation) => animation.animationName === 'pop');
      const duration = pathAnimation.effect.getComputedTiming().duration;
      const sample = (time) => {
        for (const animation of animations) animation.currentTime = time;
        return {
          offset: parseFloat(getComputedStyle(path).strokeDashoffset),
          transforms: [svg, ...svg.querySelectorAll('circle')].map((element) => {
            const matrix = new DOMMatrix(getComputedStyle(element).transform);
            return [matrix.a, matrix.b, matrix.c, matrix.d].map((value) => Number(value.toFixed(5)) || 0);
          }),
        };
      };
      const early = sample(duration * 0.1);
      const drawn = sample(duration * 0.99);
      const repeatEarly = sample(duration * 1.1);
      const repeatDrawn = sample(duration * 1.99);
      const stationary = getComputedStyle(svg).transform === 'none';
      const iterations = [pathAnimation, nodeAnimation].map(
        (animation) => animation.effect.getComputedTiming().iterations,
      );
      for (const animation of animations) animation.play();
      return {
        duration,
        draw: pathAnimation.animationName,
        pop: nodeAnimation.animationName,
        early,
        drawn,
        repeatEarly,
        repeatDrawn,
        stationary,
        iterations,
      };
    },
  );
  assert.equal(draw, 'draw');
  assert.equal(pop, 'pop');
  assert.equal(duration, 3200);
  assert.deepEqual(iterations, [Infinity, Infinity], 'The line and nodes repeat');
  assert(early.offset > drawn.offset, 'The branch draws from its root to its tips');
  assert(Math.abs(drawn.offset) < 5, 'The branch finishes drawing');
  assert(Math.abs(early.offset - repeatEarly.offset) < 1, 'The line animation repeats');
  assert(Math.abs(drawn.offset - repeatDrawn.offset) < 1, 'The fully drawn pose repeats');
  assert.deepEqual(drawn.transforms, repeatDrawn.transforms, 'The nodes settle instead of wobbling');
  assert(stationary, 'The branch illustration itself does not sway');
}

browserTest(root, async ({ browser, base }) => {
  await checkOpeningPerformance(browser, base);
  for (const size of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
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
    const googleFonts = [];
    page.on('request', (request) => {
      if (new URL(request.url()).hostname === 'fonts.googleapis.com') googleFonts.push(request.url());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('.toy:not(.measuring)');
    assert.equal(await cards.count(), pages.length);
    const heading = page.getByRole('heading', { level: 1 });
    assert(await heading.isVisible(), 'The page has a visible main heading');
    assert((await heading.innerText()).trim(), 'The main heading is non-empty');
    assert.equal(await page.locator('.home-footer a').getAttribute('href'), 'https://calebtseng.com/');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const header = await page.locator('.home-header').boundingBox();
    assert(header.height <= 68, 'The site header fits in one row');
    assert.equal(await page.getByText('Have a look around', { exact: true }).count(), 0);
    assert.equal(await page.getByText(/Pick something for me/).count(), 0);
    assert(
      await page
        .locator('.play-intro')
        .getByRole('button', { name: /Mix it up/ })
        .isVisible(),
    );
    if (size.width === 360) {
      assert.equal(await page.evaluate(() => innerWidth), 360);
      await checkMobileSizing(page);
      await page.getByRole('button', { name: 'Site menu' }).click();
      await checkMobileSizing(page);
      await page.getByRole('button', { name: /Settings/ }).click();
      await checkMobileSizing(page);
      await page.getByRole('button', { name: 'Close', exact: true }).click();
      assert.deepEqual(googleFonts, []);
    }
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
    await settleLayout(page);
    assert(await boundsFit(), 'Tidy cards fit within the board');
    const tidy = await cards.evaluateAll((elements) => elements.map((card) => card.style.getPropertyValue('--x')));
    await page.getByRole('button', { name: /Mix it up/ }).click();
    await settleLayout(page);
    assert.notDeepEqual(
      await cards.evaluateAll((elements) => elements.map((card) => card.style.getPropertyValue('--x'))),
      tidy,
    );
    assert(await boundsFit(), 'Scattered cards fit within the board');
    for (let i = 0; i < pages.length; i++) {
      const card = cards.nth(i);
      const trigger = card.locator('.toy-trigger');
      if ((await card.getAttribute('data-id')) === 'prayer-globe') {
        assert.equal(await trigger.getAttribute('href'), 'prayer-globe/');
        if (!touch) {
          await trigger.hover();
          assert(await card.locator('.toy-action').isVisible());
          await card.locator('.toy-close').click();
        }
        continue;
      }
      if (touch) await trigger.tap();
      else await trigger.hover();
      await settleLayout(page);
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.locator('.toy.is-expanded').count(), 1);
      assert.equal(await page.locator('dialog[open]').count(), 0, 'Explorations never open a dialog');
      assert(await boundsFit(), 'Expanded card remains inside board');
      assert(await card.locator('.toy-action').isVisible());
      if (size.width === 360) await checkMobileSizing(page);
      assert(
        await card
          .locator('.art *')
          .evaluateAll((elements) => elements.some((el) => getComputedStyle(el).animationName !== 'none')),
        'Each expanded illustration animates when reduced motion is not requested',
      );
      const branch = card.locator('.branch-art');
      const checkBranch = size.width === 1440 && (await card.getAttribute('data-id')) === 'church-history';
      if (checkBranch) await checkBranchLoop(branch);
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
      if (checkBranch) {
        const staticArt = () =>
          branch.evaluate((svg) => ({
            animations: svg.getAnimations({ subtree: true }).length,
            dash: getComputedStyle(svg.querySelector('path')).strokeDasharray,
            transforms: [svg, ...svg.querySelectorAll('circle')].map((el) => getComputedStyle(el).transform),
          }));
        const collapsed = await staticArt();
        assert.equal(collapsed.animations, 0);
        assert.equal(collapsed.dash, 'none');
        assert(collapsed.transforms.every((transform) => transform === 'none'));
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await trigger.press('Enter');
        assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
        assert.deepEqual(await staticArt(), collapsed, 'Reduced motion uses the full static illustration');
        await card.locator('.toy-close').click();
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      }
    }
    await cards.locator('button.toy-trigger').first().press('Enter');
    await settleLayout(page);
    assert.equal(await page.locator('.toy.is-expanded').count(), 1);
    assert(await boundsFit());
    await page.locator('h1').click();
    assert.equal(await page.locator('.toy.is-expanded').count(), 0, 'Outside pointer closes the card');
    await page.getByRole('button', { name: /A little tidier/ }).click();
    await settleLayout(page);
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
    await page.mouse.move(0, 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await first.locator('.toy-trigger').focus();
    assert.equal(await first.evaluate((el) => getComputedStyle(el).transitionDuration), '0s');
    assert(
      await first
        .locator('.art *')
        .evaluateAll((elements) => elements.every((el) => getComputedStyle(el).animationName === 'none')),
    );
    const focusedTrigger = cards.locator('button.toy-trigger').first();
    await focusedTrigger.focus();
    assert.equal(await focusedTrigger.getAttribute('aria-expanded'), 'true');
    await page.setViewportSize({ width: size.height, height: size.width });
    await settleLayout(page);
    assert(await focusedTrigger.evaluate((el) => el === document.activeElement));
    assert.equal(
      await focusedTrigger.getAttribute('aria-expanded'),
      'true',
      'Resize relayout keeps the focused card open',
    );
    assert.equal(
      await page.locator('.toy.is-expanded .toy-details').evaluate((el) => el.inert),
      false,
      'Resize relayout keeps the focused card actionable',
    );
    assert(await boundsFit(), 'Resize relayout keeps inline details inside board');
    await page.setViewportSize(size);
    await page.getByRole('button', { name: /A little tidier/ }).click();
    await page.screenshot({
      path: path.join(output, `rabbit-trails-${size.width}x${size.height}.png`),
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    if (size.width === 360) {
      await page.setViewportSize({ ...size, width: 361 });
      assert(
        await page.locator('h1 em').evaluate((element) => element.getBoundingClientRect().right <= innerWidth),
        'The headline fits just above the narrowest card breakpoint',
      );
    }
    await context.close();
    console.log(`Rabbit trails ${size.width}x${size.height}: passed`);
  }
  const noScript = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 360, height: 800 },
  });
  const fallback = await noScript.newPage();
  await fallback.goto(base);
  assert.equal(await fallback.locator('.home-fallback a:visible').count(), pages.length);
  assert.equal(await fallback.getByRole('button', { name: /Mix it up|A little tidier/ }).count(), 0);
  await checkMobileSizing(fallback);
  await noScript.close();
  console.log('Rabbit trails: hover, keyboard, touch, drag, layouts, links, reduced motion and no-JS fallback pass.');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
