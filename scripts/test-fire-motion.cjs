const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const browserTest = require('./browser-test.cjs');
const repo = path.resolve(__dirname, '..');
const root = path.join(repo, 'dist');
const output = process.env.FIRE_MOTION_EVIDENCE || path.join(repo, '.tmp/fire-motion');

module.exports = async function testFireMotion() {
    fs.mkdirSync(output, {recursive: true});
    const html = fs.readFileSync(path.join(root, 'word-made-fire/index.html'), 'utf8');
    for (const file of ['scene.js', 'motion.js']) {
        const version = createHash('sha256').update(fs.readFileSync(path.join(root, 'word-made-fire', file))).digest('hex');
        assert(html.includes(`"${file}?v=${version}"`));
    }
    const backgroundHash = createHash('sha256').update(fs.readFileSync(path.join(root, 'assets/brand/warm-pages.png'))).digest('hex');
    assert.equal(backgroundHash, '2e5558a13f2b8151cb54ffbf7913b106cead35d35cfbae1a0201c2359f02cb6c');
    assert(html.includes(`warm-pages.png?v=${backgroundHash}`));
    const evidence = {url: process.env.FIRE_MOTION_URL || 'local generated production page', backgroundHash, viewports: []};
    await browserTest(root, async ({browser, base}) => {
        const url = process.env.FIRE_MOTION_URL || base + '/word-made-fire/';
        const context = await browser.newContext({reducedMotion: 'no-preference'});
        try {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            for (const viewport of [{width: 1440, height: 1000}, {width: 390, height: 844}, {width: 320, height: 568}, {width: 844, height: 390}]) {
                await page.setViewportSize(viewport);
                await page.goto(url);
                await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.motionState.ready));
                await page.getByRole('button', {name: 'Pause artwork motion', exact: true}).click();
                const measured = await page.evaluate(() => {
                    const logo = document.querySelector('.fire-logo');
                    const canvas = logo.querySelector('canvas'), ctx = canvas.getContext('2d');
                    const original = document.createElement('canvas');
                    original.width = original.height = 1280;
                    const reference = original.getContext('2d');
                    reference.drawImage(logo.querySelector('img'), 0, 0);
                    const source = reference.getImageData(0, 0, 1280, 1280).data;
                    // Independently identify the flame region and outer wave extent from original pixels.
                    const orange = (data, x, y) => data[(y * 1280 + x) * 4] > 45 &&
                        data[(y * 1280 + x) * 4] > data[(y * 1280 + x) * 4 + 1] * 1.35;
                    const visited = new Uint8Array(1280 * 1280), components = [];
                    for (let p = 0; p < visited.length; p++) {
                        if (visited[p] || !orange(source, p % 1280, Math.floor(p / 1280))) continue;
                        const component = [p];
                        visited[p] = 1;
                        for (let i = 0; i < component.length; i++) {
                            const q = component[i], x = q % 1280;
                            for (const n of [x ? q - 1 : -1, x < 1279 ? q + 1 : -1, q - 1280, q + 1280]) {
                                if (n >= 0 && n < visited.length && !visited[n] && orange(source, n % 1280, Math.floor(n / 1280))) {
                                    visited[n] = 1;
                                    component.push(n);
                                }
                            }
                        }
                        if (component.length > 1000) components.push(component);
                    }
                    if (components.length !== 5) throw new Error('Original flame/four wave components not found');
                    components.sort((a, b) => b.length - a.length);
                    const flameMask = new Set();
                    for (const p of components[0]) {
                        const x = p % 1280, y = Math.floor(p / 1280);
                        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
                            if (x + dx >= 0 && x + dx < 1280 && y + dy >= 0 && y + dy < 1280) flameMask.add(p + dy * 1280 + dx);
                        }
                    }
                    function extent(data) {
                        let right = 0;
                        for (let y = 0; y < 900; y++) for (let x = 900; x < 1280; x++) if (orange(data, x, y)) right = Math.max(right, x);
                        return right;
                    }
                    const originalRight = extent(source);
                    if (!originalRight) throw new Error('Original outer wave not found');
                    const samples = [];
                    for (let time = 0; time <= 5600; time += 100) {
                        logo.motionState.renderer.render(time);
                        const rendered = ctx.getImageData(0, 0, 1280, 1280).data;
                        let flameChanged = 0;
                        for (const p of flameMask) {
                            const pixel = p * 4;
                            for (let c = 0; c < 4; c++) if (source[pixel + c] !== rendered[pixel + c]) { flameChanged++; break; }
                        }
                        samples.push({time, offset: extent(rendered) - originalRight, flameChanged});
                    }
                    logo.motionState.renderer.render(0);
                    const background = document.querySelector('.fire-background');
                    const gl = background.querySelector('canvas').getContext('webgl');
                    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
                    const before = new Uint8Array(width * height * 4), after = new Uint8Array(before.length);
                    background.motionState.renderer.render(0, {light: false, particles: false});
                    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, before);
                    background.motionState.renderer.render(2000, {light: false, particles: false});
                    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, after);
                    let fixedDarkChanged = 0, pageChanged = 0, pagePixels = 0;
                    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
                        const pixel = (y * width + x) * 4;
                        const changed = [0, 1, 2].some(c => Math.abs(before[pixel + c] - after[pixel + c]) > 1);
                        if (x < width * .42 && changed) fixedDarkChanged++;
                        if (x >= width * .54 && x < width * .98 && y >= height * .1 && y < height * .7) {
                            pagePixels++;
                            if (changed) pageChanged++;
                        }
                    }
                    background.motionState.renderer.render(0);
                    const bounds = background.getBoundingClientRect();
                    return {samples, flamePixels: components[0].length, flameWithAntialiasPixels: flameMask.size, originalRight, fixedDarkChanged, meshChangedPercent: pageChanged / pagePixels * 100, backgroundRatio: bounds.width / bounds.height};
                });
                assert(measured.samples.every(sample => sample.flameChanged === 0), 'All independently extracted original flame pixels and antialiased edges remain byte-identical at all 57 phases');
                const peaks = measured.samples.filter((sample, i, samples) => i > 0 && i < samples.length - 1 &&
                    sample.offset > samples[i - 1].offset && sample.offset > samples[i + 1].offset);
                assert.deepEqual(peaks.map(sample => [sample.time, sample.offset]), [[600, 68], [2100, 68]], 'Exactly two distinct full-amplitude peaks per 5.6s cycle');
                assert(measured.samples.filter(sample => sample.time >= 2700).every(sample => sample.offset === 0), 'Perceivable 2.9s paired-cycle rest');
                assert(measured.samples.filter(sample => sample.time >= 1200 && sample.time <= 1500).every(sample => sample.offset === 0), '0.3s gap between pulses');
                assert.equal(measured.fixedDarkChanged, 0);
                assert(measured.meshChangedPercent >= 5, 'Native page surfaces change without illumination or particle overlays');
                assert(Math.abs(measured.backgroundRatio - 3) < .02, 'Full selected 3:1 composition');
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                const controls = page.locator('.fire-motion-controls button');
                assert(await controls.evaluateAll(buttons => buttons.every(button => button.getBoundingClientRect().width >= 44 && button.getBoundingClientRect().height >= 44)));
                await page.locator('.fire-logo').scrollIntoViewIfNeeded();
                const frozen = await page.locator('.fire-logo').screenshot({animations: 'allow'});
                await page.waitForTimeout(350);
                assert(frozen.equals(await page.locator('.fire-logo').screenshot({animations: 'allow'})), 'Pause holds exact scene pixels');
                await page.getByRole('button', {name: 'Resume artwork motion', exact: true}).focus();
                await page.keyboard.press('Enter');
                await page.locator('.fire-logo').scrollIntoViewIfNeeded();
                await page.waitForFunction(() => document.querySelector('.fire-logo').dataset.running === 'true');
                const start = await page.locator('.fire-logo').evaluate(scene => scene.motionState.time);
                await page.waitForTimeout(1800);
                assert(await page.locator('.fire-logo').evaluate(scene => scene.motionState.time) > start + 1000, 'Actual mobile/desktop playback advances');
                await page.screenshot({path: path.join(output, `motion-${viewport.width}x${viewport.height}.png`), fullPage: true, animations: 'allow'});
                await page.getByRole('button', {name: 'Replay artwork motion', exact: true}).evaluate(button => {
                    button.addEventListener('click', () => { window.replayedTimes = [...document.querySelectorAll('[data-fire-scene]')].map(scene => scene.motionState.time); }, {once: true});
                });
                await page.getByRole('button', {name: 'Replay artwork motion', exact: true}).click();
                assert.deepEqual(await page.evaluate(() => window.replayedTimes), [0, 0]);
                if (viewport.width === 1440 || viewport.width === 390) {
                    await page.locator('.fire-logo').scrollIntoViewIfNeeded();
                    await page.waitForFunction(() => document.querySelector('.fire-logo').dataset.running === 'true');
                    const live = await page.evaluate(async originalRight => {
                        const scene = document.querySelector('.fire-logo');
                        const ctx = scene.querySelector('canvas').getContext('2d');
                        const frames = [];
                        const start = performance.now();
                        // Scrolling/automation can consume the first peak; sample the next complete real cycle.
                        const cycleStart = Math.ceil(scene.motionState.time / 5600) * 5600;
                        while (scene.motionState.time < cycleStart + 5600 && performance.now() - start < 20000) {
                            const data = ctx.getImageData(900, 0, 380, 900).data;
                            let right = 0;
                            for (let y = 0; y < 900; y++) for (let x = 0; x < 380; x++) {
                                const p = (y * 380 + x) * 4;
                                if (data[p] > 45 && data[p] > data[p + 1] * 1.35) right = Math.max(right, x + 900);
                            }
                            frames.push({time: scene.motionState.time, offset: right - originalRight});
                            await new Promise(resolve => setTimeout(resolve, 60));
                        }
                        return {frames, cycleStart, endTime: scene.motionState.time};
                    }, measured.originalRight);
                    measured.liveFrames = live.frames;
                    measured.liveCycleStart = live.cycleStart;
                    assert(live.endTime >= live.cycleStart + 5600, 'Actual playback completed the observed cycle');
                    const firstCycle = live.frames.filter(frame => frame.time >= live.cycleStart && frame.time < live.cycleStart + 5600)
                        .map(frame => ({...frame, time: frame.time - live.cycleStart}));
                    const livePeaks = firstCycle.filter((frame, i, frames) => frame.offset >= 65 && (i === 0 || frames[i - 1].offset < 65));
                    assert.equal(livePeaks.length, 2, 'Actual RAF output has two distinct peaks, not just a sought-frame proxy: ' + JSON.stringify({viewport, frames: firstCycle}));
                    assert(firstCycle.filter(frame => frame.time >= 2800).every(frame => frame.offset === 0), 'Actual paired rhythm rests between cycles');
                }
                await page.locator('#listen').scrollIntoViewIfNeeded();
                await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.dataset.running === 'false'));
                const offscreen = await page.locator('.fire-logo').evaluate(scene => scene.motionState.time);
                await page.waitForTimeout(200);
                assert.equal(await page.locator('.fire-logo').evaluate(scene => scene.motionState.time), offscreen);
                await page.emulateMedia({reducedMotion: 'reduce'});
                await page.waitForFunction(() => document.querySelector('#fire-motion-pause').disabled);
                assert(await controls.evaluateAll(buttons => buttons.every(button => button.disabled)));
                assert(await page.locator('[data-fire-scene] canvas').evaluateAll(canvases => canvases.every(canvas => getComputedStyle(canvas).visibility === 'hidden')));
                await page.emulateMedia({reducedMotion: 'no-preference'});
                await page.waitForFunction(() => !document.querySelector('#fire-motion-pause').disabled);
                evidence.viewports.push({viewport, ...measured, peaks, frozen: true, replay: true, offscreen: true, reducedMotion: true});
            }
            assert.deepEqual(errors, []);
        } finally { await context.close(); }
        for (const mode of ['no-js', 'no-webgl', 'reduced', 'context-loss']) {
            const fallback = await browser.newContext({javaScriptEnabled: mode !== 'no-js', reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference'});
            try {
                if (mode === 'no-webgl') await fallback.addInitScript(() => {
                    const getContext = HTMLCanvasElement.prototype.getContext;
                    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type === 'webgl' ? null : getContext.call(this, type, ...args); };
                });
                const page = await fallback.newPage();
                await page.goto(url);
                if (mode === 'no-webgl') await page.waitForFunction(() => document.querySelector('.fire-background').motionState.error);
                if (mode === 'context-loss') {
                    await page.waitForFunction(() => document.querySelector('.fire-background').motionState.ready);
                    await page.locator('.fire-background canvas').first().evaluate(canvas => canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
                    await page.waitForFunction(() => document.querySelector('.fire-background').motionState.error);
                }
                evidence.hiddenTab = await require('./test-fire-visibility.cjs')(url);
                assert(await page.locator('.fire-background img').isVisible());
                assert.equal(await page.locator('.fire-background canvas').first().evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
                if (mode === 'reduced') assert(await page.locator('[data-fire-scene]').evaluateAll(scenes => scenes.every(scene => !scene.motionState.ready)));
                if (mode === 'no-js' || mode === 'reduced') assert(await page.locator('.fire-motion-controls button').evaluateAll(buttons => buttons.every(button => button.disabled)));
                if (mode === 'no-webgl' || mode === 'context-loss') assert.match(await page.locator('#fire-motion-status').innerText(), /Static artwork/);
            } finally { await fallback.close(); }
        }
    });
    evidence.passed = true;
    fs.writeFileSync(path.join(output, 'motion-evidence.json'), JSON.stringify(evidence, null, 2));
    console.log('Word Made Fire: exact paired peaks, byte-identical flame, native Background B, responsive playback and static fallbacks passed.');
};
if (require.main === module) module.exports().catch(error => { console.error(error); process.exitCode = 1; });
