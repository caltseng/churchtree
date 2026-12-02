'use strict';
const assert = require('node:assert/strict');

async function nativeVisibility(browser, url, audioBytes) {
    const session = await browser.newBrowserCDPSession();
    const {targetId} = await session.send('Target.createTarget', {url: 'about:blank'});
    let other;
    try {
        const {sessionId} = await session.send('Target.attachToTarget', {targetId, flatten: false});
        let nextId = 0;
        const pending = new Map();
        session.on('Target.receivedMessageFromTarget', event => {
            if (event.sessionId !== sessionId) return;
            const message = JSON.parse(event.message), request = pending.get(message.id);
            if (!request) return;
            clearTimeout(request.timeout);
            pending.delete(message.id);
            if (message.error) request.reject(new Error(request.method + ': ' + JSON.stringify(message.error)));
            else request.resolve(message.result);
        });
        const send = (method, params = {}) => new Promise((resolve, reject) => {
            const id = ++nextId;
            const timeout = setTimeout(() => {pending.delete(id); reject(Error(method + ' timed out'));}, 10000);
            pending.set(id, {resolve, reject, timeout, method});
            session.send('Target.sendMessageToTarget', {sessionId, message: JSON.stringify({id, method, params})}).catch(error => {
                clearTimeout(timeout);
                pending.delete(id);
                reject(error);
            });
        });
        const evaluate = async expression => {
            const result = await send('Runtime.evaluate', {expression, returnByValue: true});
            assert(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
            return JSON.parse(result.result.value);
        };
        const read = (pixels = false) => evaluate(`JSON.stringify({
            hidden: document.hidden,
            scenes: [...document.querySelectorAll('[data-fire-scene]')].map(scene => ({
                effect: scene.dataset.effect, running: scene.dataset.running, time: scene.motionState?.time,
                pixels: ${pixels ? "[...scene.querySelectorAll('canvas')].map(canvas => canvas.toDataURL())" : '[]'}
            }))
        })`);
        const wait = async predicate => {
            const deadline = performance.now() + 5000;
            let state;
            do {
                state = await read();
                if (predicate(state)) return state;
                await new Promise(resolve => setTimeout(resolve, 50));
            } while (performance.now() < deadline);
            assert.fail('Native visibility state timed out: ' + JSON.stringify({...state, scenes: state.scenes.map(({running, time}) => ({running, time}))}));
        };
        await send('Runtime.runIfWaitingForDebugger');
        await send('Page.enable');
        await send('Page.navigate', {url});
        await send('Page.bringToFront');
        await wait(state => !state.hidden && state.scenes.some(scene => scene.effect === 'emberline') &&
            state.scenes.every(scene => scene.running === (scene.effect === 'emberline' ? 'false' : 'true')));
        const playback = await send('Runtime.evaluate', {expression: `(() => {
            const audio = document.querySelector('audio');
            audio.src = 'data:audio/wav;base64,${audioBytes.toString('base64')}';
            audio.loop = true;
            return audio.play();
        })()`, userGesture: true, awaitPromise: true});
        assert(!playback.exceptionDetails, 'Actual media playback starts for native visibility check');
        const foreground = await wait(state => state.scenes.every(scene => scene.running === 'true'));
        await send('Page.captureScreenshot', {format: 'png'});
        await wait(state => state.scenes.every(scene => scene.time > 0));
        other = (await session.send('Target.createTarget', {url: 'about:blank'})).targetId;
        await session.send('Target.activateTarget', {targetId: other});
        const hidden = await wait(state => state.hidden && state.scenes.every(scene => scene.running === 'false'));
        const frozen = await read(true);
        await new Promise(resolve => setTimeout(resolve, 200));
        const held = await read(true);
        assert.deepEqual(held, frozen, 'Actual hidden tab freezes clocks and rendered pixels');
        await session.send('Target.activateTarget', {targetId});
        await send('Page.captureScreenshot', {format: 'png'});
        await wait(state => !state.hidden && state.scenes.every((scene, index) =>
            scene.running === 'true' && scene.time > hidden.scenes[index].time));
        assert(foreground.scenes.length > 0);
    } finally {
        if (other) await session.send('Target.closeTarget', {targetId: other});
        await session.send('Target.closeTarget', {targetId});
        await session.detach();
    }
}

module.exports = async function smoke(browser, url) {
    const context = await browser.newContext();
    try {
        const page = await context.newPage();
        const images = [];
        page.on('response', response => {
            if (response.request().resourceType() === 'image') images.push(response);
        });
        await page.goto(url);
        await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.motionState.ready));
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        const bytes = (await Promise.all(images.map(async response => (await response.body()).length)))
            .reduce((sum, size) => sum + size, 0);
        assert(bytes < 600000, 'Fire image and animation-layer transfer budget: ' + bytes);
        await page.emulateMedia({reducedMotion: 'reduce'});
        const waves = await page.evaluate(async () => {
            const scene = document.querySelector('[data-effect="waves"]');
            const {logo} = await (await fetch(scene.dataset.layers)).json();
            const canvas = scene.querySelector('canvas');
            const inspection = document.createElement('canvas');
            inspection.width = canvas.width;
            inspection.height = canvas.height;
            const ctx = inspection.getContext('2d', {willReadFrequently: true});
            // Read a copy: inspecting the runtime context can switch its raster backend.
            const pixels = () => {
                ctx.clearRect(0, 0, inspection.width, inspection.height);
                ctx.drawImage(canvas, 0, 0);
                return ctx.getImageData(0, 0, inspection.width, inspection.height).data;
            };
            scene.motionState.renderer.render(0);
            const original = pixels();
            const scale = canvas.width / 1280;
            const left = Math.ceil(Math.max(...logo.metadata.filter(layer => layer.sign < 0).map(layer => layer.bounds[2])) * scale) + 2;
            const right = Math.floor(Math.min(...logo.metadata.filter(layer => layer.sign > 0).map(layer => layer.bounds[0])) * scale) - 2;
            const frames = [];
            for (const time of [0, 600, 1200, 1500, 2100, 2700, 4000, 5600]) {
                scene.motionState.renderer.render(time);
                const displayed = pixels();
                let changed = 0, fixedChanged = 0;
                for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
                    const p = (y * canvas.width + x) * 4;
                    if ([0, 1, 2, 3].some(channel => displayed[p + channel] !== original[p + channel])) {
                        changed++;
                        if (x >= left && x <= right) fixedChanged++;
                    }
                }
                frames.push({time, changed, fixedChanged});
            }
            return frames;
        });
        assert(waves.every(frame => frame.fixedChanged === 0), 'Flame between the source wave bounds stays fixed: ' + JSON.stringify(waves));
        assert(waves.filter(frame => frame.time === 600 || frame.time === 2100).every(frame => frame.changed > 0), 'Both wave pulses move');
        assert(waves.filter(frame => frame.time !== 600 && frame.time !== 2100).every(frame => frame.changed === 0), 'Waves return to the original between pulses and at rest');
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await page.locator('#about').scrollIntoViewIfNeeded();
        await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').dataset.running === 'false');
        const held = await page.locator('[data-effect="pages"]').evaluate(scene => scene.motionState.time);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await page.locator('[data-effect="pages"]').evaluate(scene => scene.motionState.time), held, 'Offscreen background freezes');
        await page.locator('[data-effect="pages"]').scrollIntoViewIfNeeded();
        await page.waitForFunction(time => {
            const scene = document.querySelector('[data-effect="pages"]');
            return scene.dataset.running === 'true' && scene.motionState.time > time;
        }, held);
        for (const viewport of [{width: 1440, height: 1000}, {width: 320, height: 568}, {width: 844, height: 390}]) {
            await page.setViewportSize(viewport);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Responsive layout does not overflow');
            const card = page.locator('.song-card').first();
            const layout = await card.evaluate(element => {
                const cover = element.querySelector('.song-cover').getBoundingClientRect();
                const caption = element.querySelector('.song-caption').getBoundingClientRect();
                const image = element.querySelector('.song-artwork').getBoundingClientRect();
                return {coverBottom: cover.bottom, captionTop: caption.top,
                    imageTop: image.top, coverTop: cover.top, imageBottom: image.bottom,
                    background: getComputedStyle(element.querySelector('.song-caption')).backgroundColor};
            });
            assert(layout.captionTop >= layout.coverBottom, 'Caption sits entirely below artwork');
            assert.equal(layout.imageTop, layout.coverTop, 'Artwork fills the clean cover');
            assert.equal(layout.imageBottom, layout.coverBottom);
            assert.equal(layout.background, 'rgb(0, 0, 0)', 'Caption is solid black');
            await card.locator('.song-cover').scrollIntoViewIfNeeded();
            const hoverPoint = await card.locator('.song-cover').evaluate(element => {
                const cover = element.getBoundingClientRect();
                const top = Math.max(cover.top, document.querySelector('.fire-dock').getBoundingClientRect().bottom);
                const bottom = Math.min(cover.bottom, document.querySelector('#global-player').getBoundingClientRect().top);
                return {x: cover.x + cover.width / 2, y: (top + bottom) / 2};
            });
            await page.mouse.move(hoverPoint.x, hoverPoint.y);
            assert(await card.locator('.song-details').evaluate(element => element.open), 'Desktop artwork hover reveals notes');
            const caption = await card.locator('.song-caption').boundingBox();
            await card.locator('.open-player').hover();
            assert(!await card.locator('.song-details').evaluate(element => element.open), 'Caption hover does not replace artwork');
            const after = await card.locator('.song-caption').boundingBox();
            assert.equal(after.width, caption.width, 'Hover leaves caption width unchanged');
            assert.equal(after.height, caption.height, 'Hover leaves caption height unchanged');
        }
        await page.locator('[data-effect="pages"] canvas').first().evaluate(canvas =>
            canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
        await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
        assert(await page.locator('[data-effect="pages"] img').isVisible(), 'Context loss retains static artwork');
        assert.equal(await page.locator('[data-effect="pages"]').getAttribute('data-rendered'), 'false');
    } finally { await context.close(); }
    for (const mode of ['no-js', 'reduced', 'no-webgl']) {
        const fallback = await browser.newContext({javaScriptEnabled: mode !== 'no-js', hasTouch: mode === 'no-js', reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference'});
        try {
            if (mode === 'no-webgl') await fallback.addInitScript(() => {
                const getContext = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                    return type === 'webgl' ? null : getContext.call(this, type, ...args);
                };
            });
            const page = await fallback.newPage();
            await page.goto(url);
            await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
            if (mode === 'no-webgl') await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
            assert(await page.locator('[data-effect="pages"] img').isVisible());
            assert.equal(await page.locator('[data-effect="pages"] canvas').first().evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
            if (mode === 'reduced') {
                assert(await page.locator('[data-fire-scene]').evaluateAll(scenes => scenes.every(scene => !scene.motionState.ready)));
                for (const width of [320, 360, 390, 600]) {
                    await page.setViewportSize({width, height: 844});
                    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile grid does not overflow');
                    const tiles = await page.locator('.song-card').evaluateAll(cards => cards.map(card => {
                        const box = card.getBoundingClientRect();
                        const play = card.querySelector('.open-player').getBoundingClientRect();
                        return {x: box.x, y: box.y, width: box.width, right: box.right,
                            fits: card.scrollWidth <= card.clientWidth,
                            playFits: play.width >= 44 && play.height >= 44 && play.left >= box.left && play.right <= box.right};
                    }));
                    assert(tiles.every(tile => tile.fits && tile.playFits), 'Every tile fits its content and retains its 44px Play target');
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
                assert.equal(await page.locator('.open-player:visible').count(), 0, 'No inert player buttons without JavaScript');
                const details = page.locator('.song-details').first();
                const summary = details.locator('summary');
                await summary.tap();
                assert(await details.evaluate(element => element.open), 'Native artwork disclosure opens without JavaScript');
                await summary.tap();
                assert(!await details.evaluate(element => element.open), 'Native artwork disclosure remains touch-closeable without JavaScript');
            }
        } finally { await fallback.close(); }
    }
};
module.exports.nativeVisibility = nativeVisibility;
