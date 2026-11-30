const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const browserTest = require('./browser-test.cjs');
const repo = path.resolve(__dirname, '..');
const root = path.join(repo, 'dist');
module.exports = async function testFireImages() {
    const manifest = require('../assets/word-made-fire/optimized/manifest.json');
    const assets = [...Object.values(manifest.logo.files), manifest.background, ...Object.values(manifest.covers)];
    for (const asset of assets) {
        for (const [file, hash] of [[asset.file, asset.sha256], [asset.source, asset.sourceSha256]]) {
            assert.equal(createHash('sha256').update(fs.readFileSync(path.join(repo, file))).digest('hex'), hash, file + ' provenance');
        }
    }
    assert.equal(new Set(Object.values(manifest.covers).map(asset => asset.sha256)).size, 13, 'Thirteen distinct cover derivatives');
    assert(!fs.existsSync(path.join(root, 'assets/brand/logos')), 'No public design-study directory');
    assert(!/getImageData|new Set\b/.test(fs.readFileSync(path.join(root, 'word-made-fire/scene.js'), 'utf8')), 'No startup pixel readback or per-pixel Set');
    const evidence = {channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', measurements: []};
    await browserTest(root, async ({browser, base}) => {
        for (const viewport of [{width: 1440, height: 1000}, {width: 390, height: 844}, {width: 844, height: 390}]) {
            for (const [route, ceiling] of [['/', 150000], ['/word-made-fire/', 600000]]) {
                const context = await browser.newContext({viewport, reducedMotion: 'no-preference'});
                try {
                    await context.addInitScript(() => {
                        CanvasRenderingContext2D.prototype.getImageData = () => {throw Error('Runtime pixel readback prohibited');};
                    });
                    const page = await context.newPage();
                    const errors = [], images = [];
                    page.on('pageerror', error => errors.push(error.message));
                    page.on('response', response => {
                        if (response.request().resourceType() === 'image') images.push(response);
                    });
                    await page.goto(base + route);
                    await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
                    if (route !== '/') {
                        await page.waitForFunction(() => [...document.querySelectorAll('[data-fire-scene]')].every(scene => scene.motionState.ready));
                        assert.equal(await page.locator('.song-artwork').count(), 13);
                        assert(await page.locator('.fire-logo').evaluate(scene => scene.motionState.renderer.waveBounds.length === 4));
                    }
                    // Include every loaded image and animation layer, not only the first screen.
                    const transfers = await Promise.all(images.map(async response => {
                        assert(response.ok(), response.url());
                        return {url: new URL(response.url()).pathname, bytes: (await response.body()).length};
                    }));
                    const bytes = transfers.reduce((sum, image) => sum + image.bytes, 0);
                    assert(route === '/' ? bytes <= ceiling : bytes < ceiling, route + ' image budget: ' + bytes);
                    assert.deepEqual(errors, []);
                    evidence.measurements.push({route, viewport, bytes, images: transfers});
                } finally {await context.close();}
            }
        }
    });
    if (process.env.FIRE_IMAGE_EVIDENCE) fs.writeFileSync(process.env.FIRE_IMAGE_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n');
    console.log('Image transfers: ' + evidence.measurements.map(row => row.route + ' ' + row.viewport.width + 'px=' + row.bytes + ' bytes').join('; '));
};
if (require.main === module) module.exports().catch(error => {console.error(error); process.exitCode = 1;});
