'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const catalog = require('../word-made-fire/catalog.js');
const repo = path.resolve(__dirname, '..');
const root = process.env.CHURCHTREE_TEST_ROOT ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT) : path.join(repo, 'dist');

function audioFixture() {
    const dataBytes = 16000 * 2 * 4;
    const wav = Buffer.alloc(44 + dataBytes);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + dataBytes, 4);
    wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write('data', 36); wav.writeUInt32LE(dataBytes, 40);
    return wav;
}

async function journey(browser, base, mobile = true) {
    const context = await browser.newContext({viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 850}, hasTouch: true, isMobile: mobile});
    try {
        const page = await context.newPage();
        const errors = [], providerRequests = [], mediaRequests = [], homeImages = [];
        let mediaFails = false;
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => {
            if (response.url().startsWith(base) && !response.ok()) errors.push(response.url() + ' ' + response.status());
            if (response.request().resourceType() === 'image' && new URL(page.url()).pathname === '/') homeImages.push(response);
        });
        await page.route('https://suno.com/**', route => {
            providerRequests.push(route.request().url());
            return route.fulfill({contentType: 'text/html', body: '<!doctype html><button>Provider fixture</button>'});
        });
        await page.route('https://storage.googleapis.com/**', route => {
            mediaRequests.push(route.request().url());
            if (mediaFails) return route.abort();
            const bytes = audioFixture();
            const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
            const start = range ? Number(range[1]) : 0;
            const end = range && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
            return route.fulfill({status: range ? 206 : 200, contentType: 'audio/wav',
                headers: {'accept-ranges': 'bytes', ...(range ? {'content-range': `bytes ${start}-${end}/${bytes.length}`} : {})},
                body: bytes.subarray(start, end + 1)});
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
        assert.equal(mediaRequests.length, 0, 'Media is not fetched before opening a player');
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        const records = await page.locator('.song-card').evaluateAll(cards => cards.map(card => ({
            references: JSON.parse(card.dataset.references), styles: JSON.parse(card.dataset.styles),
            audio: card.querySelector('[data-audio-url]')?.dataset.audioUrl,
            source: card.querySelector('h3 a').href
        })));
        const selected = records.find(record => record.audio && record.references.length && record.styles.length);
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
        await card.getByRole('button', {name: /^Open player:/}).focus();
        await page.keyboard.press('Enter');
        const audio = card.locator('audio');
        await audio.waitFor({state: 'visible'});
        assert.equal(await audio.getAttribute('src'), selected.audio);
        assert.equal(await audio.getAttribute('preload'), 'none');
        assert.equal(await audio.getAttribute('autoplay'), null);
        assert.equal(mediaRequests.length, 0, 'Opening does not eagerly download audio');
        assert(await audio.evaluate(element => element === document.activeElement), 'Opening focuses native controls');
        await audio.evaluate(element => { element.muted = true; });
        await page.keyboard.press('Space');
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        await page.keyboard.press('Space');
        assert(await audio.evaluate(element => element.paused), 'Keyboard pauses native audio');
        await audio.evaluate(element => new Promise(resolve => {
            element.addEventListener('seeked', resolve, {once: true});
            element.currentTime = 2;
        }));
        const seek = await audio.evaluate(element => ({time: element.currentTime, duration: element.duration,
            seekable: Array.from({length: element.seekable.length}, (_, i) => [element.seekable.start(i), element.seekable.end(i)])}));
        assert(Math.abs(seek.time - 2) < .1, 'Native media seeks: ' + JSON.stringify(seek));
        const identity = await audio.elementHandle();
        await card.locator('.song-cover').tap();
        await page.emulateMedia({reducedMotion: 'reduce'});
        assert(await card.locator('h3 a').isVisible(), 'Source title remains available with notes and player open');
        assert(await audio.evaluate((element, original) => element === original, identity), 'Metadata and reduced motion preserve player identity');
        assert(await audio.isVisible());
        await reset();
        await book.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        assert(await audio.evaluate((element, original) => element === original, identity), 'Matching filter preserves player');
        await reset();
        assert.equal(providerRequests.length, 0, 'Playback never needs Suno iframes');
        const requestsAfterPlayback = mediaRequests.length;
        assert(requestsAfterPlayback > 0, 'Playback requests media');
        await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', {
            origin: 'https://suno.com', data: {type: 'playing', playing: true}
        })));
        assert.equal(await page.locator('.playing, [data-playing="true"], .fire-ambience').count(), 0, 'Unverified messages cannot claim playback');
        await audio.evaluate(element => element.play());
        await query.fill('no-matching-book');
        assert.equal(await page.locator('audio').count(), 0, 'Filtering out removes player');
        assert(await identity.evaluate(element => element.paused && !element.hasAttribute('src')), 'Filtered media is stopped and unloaded');
        await reset();
        assert.equal(await page.locator('audio').count(), 0, 'Reset does not silently reopen player');
        await filterToggle.click();

        await card.getByRole('button', {name: /^Open player:/}).click();
        await audio.waitFor({state: 'visible'});
        await audio.evaluate(element => { element.muted = true; return element.play(); });
        const closed = await audio.elementHandle();
        await card.getByRole('button', {name: /^Close player/}).click();
        assert.equal(await page.locator('audio').count(), 0);
        assert(await closed.evaluate(element => element.paused && !element.hasAttribute('src')), 'Close stops and unloads media');
        assert(await card.getByRole('button', {name: /^Open player:/}).evaluate(element => element === document.activeElement), 'Close restores opener focus');
        await card.locator('.open-player').click();
        await audio.evaluate(element => { element.muted = true; return element.play(); });
        const superseded = await audio.elementHandle();
        const second = page.locator('.song-card').nth(1);
        await second.locator('.open-player').click();
        await second.locator('audio').evaluate(element => { element.muted = true; return element.play(); });
        await superseded.evaluate(element => {
            element.dispatchEvent(new Event('play'));
            element.dispatchEvent(new Event('error'));
        });
        assert.equal(await page.locator('audio').count(), 1, 'Only one player stays open');
        assert.equal(await card.locator('.player-status').textContent(), '', 'Detached media events cannot alter a closed player');
        assert(await superseded.evaluate(element => element.paused && !element.hasAttribute('src')), 'Another song stops the previous recording');
        await second.locator('.close-player').click();
        mediaFails = true;
        await card.locator('.open-player').click();
        await audio.evaluate(element => element.play().catch(() => {}));
        await card.getByRole('status').filter({hasText: 'Audio unavailable'}).waitFor();
        assert(await card.getByRole('link', {name: 'Open MP3', exact: true}).isVisible());
        const fallback = card.getByRole('link', {name: 'Listen on Suno', exact: true});
        assert.equal(await fallback.getAttribute('href'), selected.source);
        await fallback.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(selected.source);
        assert.equal(providerRequests.at(-1), selected.source, 'Failure fallback navigates to the original recording');
        mediaFails = false;
        await page.goBack();
        await card.locator('.open-player').click();
        await card.getByRole('button', {name: /^Close player/}).click();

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
    const data = require('../word-made-fire/data.cjs');
    catalog.validate(data);
    assert.equal(data.songs.length, 14);
    const titles = new Map(data.songs.map(song => [song.id, song.title]));
    for (const [id, title] of [
        ['9eb6a528-01e5-47fd-bae3-7a885e8c7c98', 'Pure & Faultless'],
        ['5e70d401-e4cc-4da5-9f53-d5d358fcf6d8', 'Nothing Lacking'],
        ['bffc0b2c-ddb7-4d76-8cac-952f179fa356', 'Seek the Peace'],
        ['f814a483-a16c-4887-a2a4-94ab11e40ed2', "Tomorrow's Wonders"],
        ['f65f0acc-6ee1-4070-b582-b0b10f24f531', 'Take Up Your Cross']
    ]) assert.equal(titles.get(id), title);
    for (const mutate of [
        data => { data.songs[1].id = data.songs[0].id; },
        data => { data.playback.songs.pop(); },
        data => { data.playback.songs[1].sunoId = data.playback.songs[0].sunoId; },
        data => { data.playback.songs[0].publicUrl = 'https://example.com/audio.mp3'; },
        data => { data.playback.songs[0].sunoUrl = data.playback.songs[1].sunoUrl; },
        data => { data.playback.songs[0].title = 'Incorrect title'; },
        data => { data.playback.songs[0].reference = 'Matthew 16:24-26'; }
    ]) {
        const invalid = structuredClone(data);
        mutate(invalid);
        assert.throws(() => catalog.validate(invalid));
    }
    await browserTest(root, async ({browser, base}) => {
        await journey(browser, base);
        await journey(browser, base, false);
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
