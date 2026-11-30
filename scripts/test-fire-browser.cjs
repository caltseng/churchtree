'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const catalog = require('../word-made-fire/catalog.js');
const repo = path.resolve(__dirname, '..');
const root = process.env.CHURCHTREE_TEST_ROOT ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT) : path.join(repo, 'dist');

async function journey(browser, base) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    try {
        const page = await context.newPage();
        const errors = [], providerRequests = [], homeImages = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => {
            if (response.url().startsWith(base) && !response.ok()) errors.push(response.url() + ' ' + response.status());
            if (response.request().resourceType() === 'image' && new URL(page.url()).pathname === '/') homeImages.push(response);
        });
        await page.route('https://suno.com/**', route => {
            providerRequests.push(route.request().url());
            return route.fulfill({contentType: 'text/html', body: '<!doctype html><button>Provider fixture</button>'});
        });
        await page.goto(base + '/');
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        const homeBytes = (await Promise.all(homeImages.map(async response => (await response.body()).length)))
            .reduce((sum, bytes) => sum + bytes, 0);
        assert(homeBytes <= 150000, 'Home image transfer budget: ' + homeBytes);
        const homeLink = page.locator('.tool-card[data-id="word-made-fire"]');
        const route = new URL(await homeLink.getAttribute('href'), page.url()).href;
        await homeLink.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(route);
        assert.equal(await page.locator('.fire-lead').innerText(), 'Ancient words. Fresh beats.');
        assert.equal(await page.locator('iframe, audio, video').count(), 0, 'No unsolicited playback');
        assert.equal(providerRequests.length, 0, 'Provider is not contacted before Play');
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        const records = await page.locator('.song-card').evaluateAll(cards => cards.map(card => ({
            references: JSON.parse(card.dataset.references), styles: JSON.parse(card.dataset.styles),
            embed: card.querySelector('[data-embed-url]')?.dataset.embedUrl,
            source: card.querySelector('h3 a').href
        })));
        const selected = records.find(record => record.embed && record.references.length && record.styles.length);
        assert(selected, 'A playable, filterable record is available');
        assert(records.every(record => catalog.providerUrl(record.source, 'song')), 'Listening links use the allowed provider');
        const card = page.locator('.song-card').nth(records.indexOf(selected));
        const reference = selected.references[0];
        const query = page.getByRole('searchbox', {name: 'Bible reference'});
        const style = page.getByLabel('Style', {exact: true});
        const book = page.getByRole('radiogroup', {name: 'Book of the Bible', exact: true});
        const filterToggle = page.getByRole('button', {name: 'Filters', exact: true});
        const panel = page.locator('#fire-filters-panel');
        const openFilters = async () => {
            if (!await panel.isVisible()) await filterToggle.click();
        };
        const visibleSources = () => page.locator('.song-card:visible h3 a').evaluateAll(links => links.map(link => link.href));
        const reset = async () => {
            await openFilters();
            await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
        };
        assert(!await panel.isVisible(), 'Filters start collapsed');
        await filterToggle.focus();
        await page.keyboard.press('Tab');
        assert(await page.evaluate(() => !document.activeElement.closest('#fire-filters-panel')), 'Closed panel has no keyboard stop');
        await openFilters();
        await book.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        await query.fill(catalog.referenceLabel(reference));
        await style.selectOption(selected.styles[0]);
        const expected = records.filter(record => record.styles.includes(selected.styles[0]) &&
            record.references.some(ref => ref.book === reference.book && ref.chapter === reference.chapter &&
                (reference.start === null || (ref.start !== null && ref.start <= reference.end && ref.end >= reference.start))));
        assert.deepEqual(await visibleSources(), expected.map(record => record.source), 'Book, passage and style constraints combine');
        const filteredUrl = page.url();
        await query.press('Enter');
        assert.equal(page.url(), filteredUrl, 'Search does not submit/reload');
        await query.press('Escape');
        assert(!await panel.isVisible());
        assert(await filterToggle.evaluate(element => element === document.activeElement), 'Escape restores filter focus');
        await openFilters();
        assert.equal(await query.inputValue(), catalog.referenceLabel(reference), 'Reopening retains filters');
        await query.fill('no-matching-book');
        assert.deepEqual(await visibleSources(), []);
        assert(await page.locator('#no-songs').isVisible(), 'Empty state is accessible');
        await reset();
        assert.deepEqual(await visibleSources(), records.map(record => record.source));
        assert(!await page.locator('#no-songs').isVisible());
        assert.equal(await query.inputValue(), '');
        assert.equal(await style.inputValue(), '');
        assert.equal(await book.locator('input:checked').inputValue(), '');
        await filterToggle.click();

        const details = card.locator('.song-details');
        const summary = details.locator('summary');
        assert(await summary.evaluate(element => [...element.childNodes].every(node =>
            node.nodeType === Node.ELEMENT_NODE && getComputedStyle(node).clipPath === 'inset(50%)'
        ) && getComputedStyle(element).listStyleType === 'none'), 'Details text and marker are visually hidden');
        assert.match(await summary.textContent(), /^Details: .+/, 'Artwork disclosure retains its accessible name');
        const relativeBounds = locator => locator.evaluate(element => {
            const bounds = element.getBoundingClientRect();
            const parent = element.closest('.song-card').getBoundingClientRect();
            return {x: bounds.x - parent.x, y: bounds.y - parent.y, width: bounds.width, height: bounds.height};
        });
        const captionBounds = await relativeBounds(card.locator('.song-caption'));
        const playBounds = await relativeBounds(card.locator('.open-player'));
        await card.locator('.song-cover').tap();
        assert(await details.evaluate(element => element.open), 'First artwork touch pins notes without prior keyboard focus');
        await card.locator('.song-cover').tap();
        assert(!await details.evaluate(element => element.open), 'Second artwork touch closes notes without prior keyboard focus');
        await summary.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await summary.evaluate(element => getComputedStyle(element).outlineStyle), 'solid', 'Artwork keyboard focus is visible');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Enter');
        assert(await details.evaluate(element => element.open), 'Keyboard reveals metadata');
        await page.keyboard.press('Escape');
        assert(!await details.evaluate(element => element.open));
        await card.locator('.song-cover').tap();
        assert(await details.evaluate(element => element.open), 'Touch pins metadata');
        assert.deepEqual(await relativeBounds(card.locator('.song-caption')), captionBounds, 'Notes do not move the permanent caption');
        assert.deepEqual(await relativeBounds(card.locator('.open-player')), playBounds, 'Notes do not move Play');
        await card.locator('.song-cover').tap();
        assert(!await details.evaluate(element => element.open));
        await card.getByRole('button', {name: /^Play\b/}).focus();
        await page.keyboard.press('Enter');
        const frame = card.locator('iframe');
        await frame.waitFor({state: 'visible'});
        await card.frameLocator('iframe').getByRole('button', {name: 'Provider fixture'}).waitFor();
        assert.equal(await frame.getAttribute('src'), selected.embed);
        assert.equal(await frame.getAttribute('allow'), 'encrypted-media');
        assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-popups');
        assert.equal(await frame.getAttribute('referrerpolicy'), 'no-referrer');
        assert.equal(await page.locator('.player-status, .retry-player').count(), 0, 'No per-player messages or retry controls');
        const identity = await frame.elementHandle();
        await card.locator('.song-cover').tap();
        await page.emulateMedia({reducedMotion: 'reduce'});
        assert(await card.locator('h3 a').isVisible(), 'Source title remains available with notes and player open');
        assert(await frame.evaluate((element, original) => element === original, identity), 'Metadata and reduced motion preserve player identity');
        assert(await frame.isVisible());
        await reset();
        await book.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        assert(await frame.evaluate((element, original) => element === original, identity), 'Matching filter preserves player');
        await reset();
        assert.equal(providerRequests.length, 1, 'Disclosure, filters and reset do not reload player');
        await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', {
            origin: 'https://suno.com', data: {type: 'playing', playing: true}
        })));
        assert.equal(await page.locator('.playing, [data-playing="true"], .fire-ambience').count(), 0, 'Unverified messages cannot claim playback');
        await query.fill('no-matching-book');
        assert.equal(await page.locator('iframe').count(), 0, 'Filtering out removes player');
        await reset();
        assert.equal(await page.locator('iframe').count(), 0, 'Reset does not silently reopen player');
        await filterToggle.click();

        await card.getByRole('button', {name: /^Play\b/}).click();
        await frame.waitFor({state: 'visible'});
        await card.getByRole('button', {name: /^Close player/}).click();
        assert.equal(await page.locator('iframe').count(), 0);
        assert(await card.getByRole('button', {name: /^Play\b/}).evaluate(element => element === document.activeElement), 'Close restores Play focus');
        await page.unroute('https://suno.com/**');
        await page.route('https://suno.com/**', route => route.abort());
        await page.clock.install();
        await card.getByRole('button', {name: /^Play\b/}).click();
        await page.clock.fastForward(16000);
        assert.equal(await page.locator('.player-status, .retry-player').count(), 0, 'Unavailable provider does not add messages or retry controls');
        assert(await card.locator('h3 a').isVisible(), 'Direct Suno link remains available when the provider fails');
        await card.getByRole('button', {name: /^Close player/}).click();
        await page.clock.resume();

        await page.route(route, async request => {
            const response = await request.fetch();
            const html = (await response.text()).replace(/data-styles="[^"]*"/, 'data-styles="[]"')
                .replace(/data-references="[^"]*"/, 'data-references="[]"');
            await request.fulfill({response, body: html});
        });
        await page.goto(route);
        await openFilters();
        await style.selectOption('__unknown');
        const unknownSources = await visibleSources();
        assert(unknownSources.includes(records[0].source), 'Unknown metadata remains discoverable');
        await book.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        assert(!(await visibleSources()).includes(records[0].source), 'Unknown references cannot match a book');
        await reset();
        await page.unroute(route);

        await page.route(base + '/nested/**', async request => {
            const url = new URL(request.request().url());
            const response = await request.fetch({url: base + url.pathname.slice('/nested'.length) + url.search});
            await request.fulfill({response});
        });
        await page.goto(base + '/nested/word-made-fire/#listen');
        await page.reload();
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile deep link fits viewport');
        await page.getByRole('link', {name: 'Explore Main Branch', exact: true}).click();
        await page.waitForURL(base + '/nested/#explore');
        assert.deepEqual(errors, []);
    } finally { await context.close(); }
}

module.exports = async function testFire() {
    const start = performance.now();
    await browserTest(root, async ({browser, base}) => {
        await journey(browser, base);
        await require('./test-fire-visibility.cjs')(browser, base + '/word-made-fire/');
    }, {
        channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge',
        args: ['--window-size=1280,850'],
        ignoreDefaultArgs: ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
    });
    const seconds = (performance.now() - start) / 1000;
    console.log(`Word Made Fire journey + smoke: ${seconds.toFixed(2)}s (CI budget: 30s)`);
    if (process.env.CI) assert(seconds <= 30, 'Fire checks must finish within 30 seconds in CI');
};
if (require.main === module) module.exports().catch(error => {console.error(error); process.exitCode = 1;});
