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
};
