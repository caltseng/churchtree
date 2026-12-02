'use strict';
const assert = require('node:assert/strict');

module.exports = async function visibility(browser, url, audioBytes, songCount) {
    const context = await browser.newContext({reducedMotion: 'no-preference'});
    try {
        const page = await context.newPage();
        const images = [];
        page.on('response', response => {
            if (response.request().resourceType() === 'image') images.push(response);
        });
        await page.route('https://storage.googleapis.com/**', route =>
            route.fulfill({contentType: 'audio/wav', body: audioBytes}));
        await page.goto(url);
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        assert((await Promise.all(images.map(async response => (await response.body()).length)))
            .reduce((sum, size) => sum + size, 0) < 600000, 'Fire image transfer stays below 600 KB');
        await page.locator('#play-all').click();
        await page.locator('audio').evaluate(audio => { audio.loop = true; });
        await page.waitForFunction(() => document.querySelector('[data-effect="emberline"]').dataset.running === 'true');
        const scene = page.locator('[data-effect="emberline"]');
        const before = await scene.locator('canvas').evaluate(canvas => canvas.toDataURL());
        await page.waitForFunction(pixels => document.querySelector('[data-effect="emberline"] canvas').toDataURL() !== pixels, before);
        assert(await scene.locator('canvas').isVisible(), 'Playing audio draws visible decoration');

        const session = await context.newCDPSession(page);
        const other = await context.newPage();
        // Playwright's focus emulation otherwise keeps background pages visible.
        await session.send('Emulation.setFocusEmulationEnabled', {enabled: false});
        const foreground = await context.newCDPSession(other);
        await foreground.send('Emulation.setFocusEmulationEnabled', {enabled: false});
        await foreground.send('Page.bringToFront');
        await page.waitForFunction(() => document.hidden &&
            document.querySelector('[data-effect="emberline"]').dataset.running === 'false');
        const frozen = await scene.evaluate(element => ({
            time: element.motionState.time, pixels: element.querySelector('canvas').toDataURL()
        }));
        await other.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.deepEqual(await scene.evaluate(element => ({
            time: element.motionState.time, pixels: element.querySelector('canvas').toDataURL()
        })), frozen, 'A real hidden tab freezes the clock and canvas');
        await session.send('Page.bringToFront');
        await page.waitForFunction(time => !document.hidden &&
            document.querySelector('[data-effect="emberline"]').motionState.time > time, frozen.time);
        await other.close();
        await session.detach();
        await page.emulateMedia({reducedMotion: 'reduce'});
        await page.waitForFunction(() => document.querySelector('[data-effect="emberline"]').dataset.running === 'false');
        assert.equal(await scene.locator('canvas').evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
        assert(await page.locator('audio').evaluate(audio => !audio.paused), 'Reduced motion leaves playback alone');
        await page.locator('#player-play').click();
        assert(await page.locator('audio').evaluate(audio => audio.paused));
        for (const viewport of [{width: 320, height: 740}, {width: 844, height: 390}, {width: 1440, height: 1000}]) {
            await page.setViewportSize(viewport);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            const tiles = await page.locator('.song-card').evaluateAll(cards => cards.map(card => ({
                fits: card.scrollWidth <= card.clientWidth,
                y: card.getBoundingClientRect().y,
                play: card.querySelector('.open-player').getBoundingClientRect().width
            })));
            assert.equal(tiles.length, songCount);
            assert(tiles.every(tile => tile.fits && tile.play >= 44));
            if (viewport.width <= 600 && tiles.length > 1) assert.equal(tiles[0].y, tiles[1].y);
        }
    } finally { await context.close(); }
    for (const mode of ['no-js', 'no-webgl']) {
        const fallback = await browser.newContext({javaScriptEnabled: mode !== 'no-js', hasTouch: true});
        try {
            if (mode === 'no-webgl') await fallback.addInitScript(() => {
                const original = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                    return type === 'webgl' ? null : original.call(this, type, ...args);
                };
            });
            const page = await fallback.newPage();
            await page.goto(url);
            if (mode === 'no-webgl') await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
            assert(await page.locator('[data-effect="pages"] img').isVisible());
            assert.equal(await page.locator('[data-effect="pages"] canvas').first()
                .evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
            if (mode === 'no-js') {
                assert(await page.locator('.song-card h3 a').first().isVisible());
                assert.equal(await page.locator('.open-player:visible').count(), 0);
                const details = page.locator('.song-details').first();
                await details.locator('summary').tap();
                assert(await details.evaluate(element => element.open));
                await details.locator('summary').tap();
                assert(!await details.evaluate(element => element.open));
            }
        } finally { await fallback.close(); }
    }
    await page
      .locator('[data-effect="pages"] canvas')
      .first()
      .evaluate((canvas) => canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
    await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
    assert(await page.locator('[data-effect="pages"] img').isVisible(), 'Context loss retains static artwork');
    assert.equal(await page.locator('[data-effect="pages"]').getAttribute('data-rendered'), 'false');
  } finally {
    await context.close();
  }
  for (const mode of ['no-js', 'reduced', 'no-webgl']) {
    const fallback = await browser.newContext({
      javaScriptEnabled: mode !== 'no-js',
      hasTouch: mode === 'no-js',
      reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
    });
    try {
      if (mode === 'no-webgl')
        await fallback.addInitScript(() => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            return type === 'webgl' ? null : getContext.call(this, type, ...args);
          };
        });
      const page = await fallback.newPage();
      await page.goto(url);
      await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
      if (mode === 'no-webgl')
        await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
      assert(await page.locator('[data-effect="pages"] img').isVisible());
      assert.equal(
        await page
          .locator('[data-effect="pages"] canvas')
          .first()
          .evaluate((canvas) => getComputedStyle(canvas).visibility),
        'hidden',
      );
      if (mode === 'reduced') {
        assert(
          await page
            .locator('[data-fire-scene]')
            .evaluateAll((scenes) => scenes.every((scene) => !scene.motionState.ready)),
        );
        for (const width of [320, 360, 390, 600]) {
          await page.setViewportSize({ width, height: 844 });
          assert(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            'Mobile grid does not overflow',
          );
          const tiles = await page.locator('.song-card').evaluateAll((cards) =>
            cards.map((card) => {
              const box = card.getBoundingClientRect();
              const play = card.querySelector('.open-player').getBoundingClientRect();
              return {
                x: box.x,
                y: box.y,
                width: box.width,
                right: box.right,
                fits: card.scrollWidth <= card.clientWidth,
                playFits: play.width >= 44 && play.height >= 44 && play.left >= box.left && play.right <= box.right,
              };
            }),
          );
          assert(
            tiles.every((tile) => tile.fits && tile.playFits),
            'Every tile fits its content and retains its 44px Play target',
          );
          assert.equal(tiles.length, 14, 'Mobile grid retains the full catalog');
          for (let index = 0; index < tiles.length; index += 2) {
            assert.equal(tiles[index].y, tiles[index + 1].y, 'Mobile tiles share a two-column row');
            assert(tiles[index + 1].x >= tiles[index].right, 'Mobile columns do not overlap');
            assert.equal(tiles[index].width, tiles[index + 1].width, 'Mobile columns have equal widths');
            if (index > 0) assert(tiles[index].y > tiles[index - 2].y, 'Next pair starts a new row');
          }
        }
      }
      if (mode === 'no-js') {
        assert(await page.locator('.song-card h3 a').first().isVisible(), 'Static listening links remain usable');
        assert.equal(
          await page.locator('.open-player:visible').count(),
          0,
          'No inert player buttons without JavaScript',
        );
        const details = page.locator('.song-details').first();
        const summary = details.locator('summary');
        await summary.tap();
        assert(await details.evaluate((element) => element.open), 'Native artwork disclosure opens without JavaScript');
        await summary.tap();
        assert(
          !(await details.evaluate((element) => element.open)),
          'Native artwork disclosure remains touch-closeable without JavaScript',
        );
      }
    } finally {
      await fallback.close();
    }
  }
};
