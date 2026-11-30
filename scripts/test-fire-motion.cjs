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
    const backgroundHash = createHash('sha256').update(fs.readFileSync(path.join(root, 'assets/word-made-fire/optimized/warm-pages.webp'))).digest('hex');
    const manifest = require('../assets/word-made-fire/optimized/manifest.json');
    assert.equal(manifest.background.sourceSha256, createHash('sha256').update(fs.readFileSync(path.join(repo, manifest.background.source))).digest('hex'));
    assert(html.includes(`warm-pages.webp?v=${backgroundHash}`));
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
                await page.emulateMedia({reducedMotion: 'reduce'});
                await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.dataset.running === 'false'));
                const measured = await page.evaluate(() => {
                    const logo = document.querySelector('.fire-logo');
                    const canvas = logo.querySelector('canvas'), ctx = canvas.getContext('2d');
                    const original = document.createElement('canvas');
                    original.width = original.height = 1280;
                    const reference = original.getContext('2d', {willReadFrequently: true});
                    reference.drawImage(logo.querySelector('img'), 0, 0, 1280, 1280);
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
                    function extent(data, side) {
                        let right = 0;
                        for (let y = 0; y < side * .75; y++) for (let x = Math.floor(side * .7); x < side; x++) {
                            const p = (y * side + x) * 4;
                            if (data[p] > 45 && data[p] > data[p + 1] * 1.35) right = Math.max(right, x);
                        }
                        return right;
                    }
                    const side = canvas.width;
                    const poster = document.createElement('canvas');
                    poster.width = poster.height = side;
                    const posterCtx = poster.getContext('2d');
                    posterCtx.imageSmoothingQuality = 'high';
                    posterCtx.drawImage(logo.querySelector('img'), 0, 0, side, side);
                    const originalRight = extent(posterCtx.getImageData(0, 0, side, side).data, side);
                    if (!originalRight) throw new Error('Original outer wave not found');
                    const posterPixels = posterCtx.getImageData(0, 0, side, side).data;
                    const displayedFlame = new Set([...flameMask].map(p =>
                        Math.min(side - 1, Math.floor(Math.floor(p / 1280) * side / 1280)) * side +
                        Math.min(side - 1, Math.floor((p % 1280) * side / 1280))));
                    const samples = [];
                    for (let time = 0; time <= 5600; time += 100) {
                        logo.motionState.renderer.render(time);
                        const displayed = ctx.getImageData(0, 0, side, side).data;
                        let flameChanged = 0, flameChannelDifference = 0;
                        for (const p of displayedFlame) {
                            const pixel = p * 4;
                            const difference = Math.max(...[0, 1, 2, 3].map(c => Math.abs(posterPixels[pixel + c] - displayed[pixel + c])));
                            if (difference) flameChanged++;
                            flameChannelDifference = Math.max(flameChannelDifference, difference);
                        }
                        samples.push({time, offset: extent(displayed, side) - originalRight, flameChanged, flameChannelDifference});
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
                    const masthead = document.querySelector('.fire-masthead').getBoundingClientRect();
                    return {samples, scale: side / 1280, side, flamePixels: components[0].length, flameWithAntialiasPixels: flameMask.size, originalRight, fixedDarkChanged, meshChangedPercent: pageChanged / pagePixels * 100, background: {width: bounds.width, height: bounds.height}, masthead: {width: masthead.width, height: masthead.height}};
                });
                // Moving adjacent waves alter a few downsampling edge channels by at most two 8-bit levels.
                assert(measured.samples.every(sample => sample.flameChannelDifference <= 2), 'Displayed flame stays fixed within two 8-bit resampling levels at all 57 phases: ' + JSON.stringify(measured.samples));
                const pulses = [];
                measured.samples.forEach((sample, index) => {
                    if (sample.offset <= 0) return;
                    if (!index || measured.samples[index - 1].offset <= 0) pulses.push([]);
                    pulses[pulses.length - 1].push(sample);
                });
                assert.equal(pulses.length, 2, 'Two distinct outward pulses per cycle');
                const peaks = pulses.map(pulse => Math.max(...pulse.map(sample => sample.offset)));
                assert(peaks.every(offset => Math.abs(offset - 68 * measured.scale) <= 1), 'Both peaks retain the original amplitude at display scale');
                assert(measured.samples.filter(sample => sample.time >= 2700).every(sample => sample.offset === 0), 'Perceivable 2.9s paired-cycle rest');
                assert(measured.samples.filter(sample => sample.time >= 1200 && sample.time <= 1500).every(sample => sample.offset === 0), '0.3s gap between pulses');
                assert.equal(measured.fixedDarkChanged, 0);
                assert(measured.meshChangedPercent >= 5, 'Native page surfaces change without illumination or particle overlays');
                assert.deepEqual(measured.background, measured.masthead, 'Selected image fills the entire masthead');
                assert(measured.side <= Math.ceil((viewport.width <= 600 ? 48 : 72) * 2), 'Logo rendering is bounded to displayed size/DPR');
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                assert.equal(await page.locator('.fire-motion-controls button').count(), 0, 'Owner removed animation controls');
                await page.locator('.fire-logo').scrollIntoViewIfNeeded();
                const frozen = await page.locator('.fire-logo').screenshot({animations: 'allow'});
                await page.waitForTimeout(350);
                assert(frozen.equals(await page.locator('.fire-logo').screenshot({animations: 'allow'})), 'Reduced motion holds original static pixels');
                await page.emulateMedia({reducedMotion: 'no-preference'});
                await page.locator('.fire-logo').scrollIntoViewIfNeeded();
                await page.waitForFunction(() => document.querySelector('.fire-logo').dataset.running === 'true');
                const start = await page.locator('.fire-logo').evaluate(scene => scene.motionState.time);
                await page.waitForTimeout(1800);
                assert(await page.locator('.fire-logo').evaluate(scene => scene.motionState.time) > start + 1000, 'Actual mobile/desktop playback advances');
                await page.screenshot({path: path.join(output, `motion-${viewport.width}x${viewport.height}.png`), fullPage: true, animations: 'allow'});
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
                            const side = scene.querySelector('canvas').width;
                            const data = ctx.getImageData(0, 0, side, side).data;
                            let right = 0;
                            for (let y = 0; y < side * .75; y++) for (let x = Math.floor(side * .7); x < side; x++) {
                                const p = (y * side + x) * 4;
                                if (data[p] > 45 && data[p] > data[p + 1] * 1.35) right = Math.max(right, x);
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
                    const threshold = Math.max(1, Math.floor(68 * measured.scale) - 1);
                    const livePeaks = firstCycle.filter((frame, i, frames) => frame.offset >= threshold && (i === 0 || frames[i - 1].offset < threshold));
                    assert.equal(livePeaks.length, 2, 'Actual RAF output has two distinct peaks, not just a sought-frame proxy: ' + JSON.stringify({viewport, frames: firstCycle}));
                    assert(firstCycle.filter(frame => frame.time >= 2800).every(frame => frame.offset === 0), 'Actual paired rhythm rests between cycles');
                }
                await page.locator('#about').scrollIntoViewIfNeeded();
                await page.waitForFunction(() => document.querySelector('.fire-background').dataset.running === 'false');
                const offscreen = await page.locator('.fire-background').evaluate(scene => scene.motionState.time);
                await page.waitForTimeout(200);
                assert.equal(await page.locator('.fire-background').evaluate(scene => scene.motionState.time), offscreen);
                assert.equal(await page.locator('.fire-logo').evaluate(scene => scene.dataset.running), 'true', 'Docked logo stays visible while browsing');
                await page.emulateMedia({reducedMotion: 'reduce'});
                await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.dataset.running === 'false'));
                assert(await page.locator('[data-fire-scene] canvas').evaluateAll(canvases => canvases.every(canvas => getComputedStyle(canvas).visibility === 'hidden')));
                await page.emulateMedia({reducedMotion: 'no-preference'});
                await page.waitForFunction(() => document.querySelector('.fire-logo').dataset.running === 'true');
                evidence.viewports.push({viewport, ...measured, peaks, frozen: true, offscreen: true, reducedMotion: true});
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
                assert(await page.locator('.fire-background img').isVisible());
                assert.equal(await page.locator('.fire-background canvas').first().evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
                if (mode === 'reduced') assert(await page.locator('[data-fire-scene]').evaluateAll(scenes => scenes.every(scene => !scene.motionState.ready)));
                if (mode === 'no-js' || mode === 'reduced') assert.equal(await page.locator('.fire-motion-controls button').count(), 0);
                if (mode === 'no-webgl' || mode === 'context-loss') assert.match(await page.locator('#fire-motion-status').innerText(), /Static artwork/);
            } finally { await fallback.close(); }
        }
        evidence.hiddenTab = await require('./test-fire-visibility.cjs')(url);
    });
    evidence.passed = true;
    fs.writeFileSync(path.join(output, 'motion-evidence.json'), JSON.stringify(evidence, null, 2));
    console.log('Word Made Fire: exact paired peaks, stationary flame within two 8-bit resampling levels, native Background B, responsive playback and static fallbacks passed.');
};
if (require.main === module) module.exports().catch(error => { console.error(error); process.exitCode = 1; });
