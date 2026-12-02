'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const catalog = require('../word-made-fire/catalog.js');
const repo = path.resolve(__dirname, '..');
const root = process.env.CHURCHTREE_TEST_ROOT ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT) : path.join(repo, 'dist');

async function exposePlayerControl(page, selector, keyboard = false) {
    const toggle = ['#player-volume', '#player-mute'].includes(selector) ? '#player-volume-toggle'
        : ['#player-mp3', '#player-source'].includes(selector) ? '#player-more' : null;
    if (toggle && !await page.locator(selector).isVisible()) {
        if (keyboard) {
            await page.locator(toggle).focus();
            await page.keyboard.press('Enter');
        } else await page.locator(toggle).click();
    }
}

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

async function freshStarts(browser, base, realMedia = false) {
    if (realMedia) {
        const session = await browser.newBrowserCDPSession();
        const command = await session.send('Browser.getBrowserCommandLine');
        assert(!command.arguments.some(argument => /--autoplay-policy|--mute-audio/.test(argument)),
            'Real-media checks use normal autoplay policy and no browser audio muting');
        await session.detach();
    }
    const cases = [
        ['mouse', '#player-play'], ['keyboard', '#player-play'], ['touch', '#player-play'],
        ['mouse', '.open-player'], ['keyboard', '.open-player'], ['touch', '.open-player'],
        ['mouse', '#play-all'], ['keyboard', '#play-all'], ['touch', '#play-all'],
        ['mouse', '#shuffle'], ['keyboard', '#shuffle'], ['touch', '#shuffle']
    ];
    const run = async ([gesture, target]) => {
        const context = await browser.newContext({
            viewport: gesture === 'touch' ? {width: 390, height: 844} : {width: 1280, height: 850},
            isMobile: gesture === 'touch', hasTouch: gesture === 'touch',
            reducedMotion: realMedia ? 'no-preference' : 'reduce'
        });
        try {
            const page = await context.newPage();
            const random = gesture === 'mouse' ? 0 : gesture === 'keyboard' ? .5 : .999999;
            await page.addInitScript(value => { Math.random = () => value; }, random);
            if (!realMedia) await page.route('https://storage.googleapis.com/**', route =>
                route.fulfill({contentType: 'audio/wav', body: audioFixture()}));
            await page.addInitScript(() => {
                window.initialPlayCalls = 0;
                const original = HTMLMediaElement.prototype.play;
                HTMLMediaElement.prototype.play = function (...args) {
                    window.initialPlayCalls++;
                    return original.apply(this, args);
                };
            });
            await page.goto(base + '/word-made-fire/');
            const button = page.locator(target).first();
            await button.waitFor({state: 'visible'});
            if (target === '#play-all' || target === '#shuffle') {
                const name = target === '#play-all' ? 'Play All' : 'Shuffle';
                assert.equal(await button.getAttribute('aria-label'), name);
                assert.equal(await button.getAttribute('title'), name);
                assert.equal((await button.innerText()).trim(), '', 'Library actions have no visible word labels');
                assert.equal(await button.locator('svg[aria-hidden="true"]').count(), 1);
            }
            const sources = await page.locator('[data-audio-url]').evaluateAll(buttons => buttons.map(button => button.dataset.audioUrl));
            const initialSource = sources[Math.floor(random * sources.length)];
            assert.equal(await page.locator('audio').getAttribute('src'), initialSource, 'Fresh selection follows controlled random playable index');
            assert(await page.locator('audio').evaluate(audio =>
                audio.paused && audio.currentTime === 0 && !audio.muted && audio.volume === 1));
            assert.equal(await page.evaluate(() => window.initialPlayCalls), 0, 'Preselection never calls play');
            assert.equal(await page.locator('#player-play').getAttribute('aria-label'), 'Play');
            const selected = page.locator('.open-player[aria-current="true"]');
            assert.equal(await page.locator('#player-title').textContent(), await selected.getAttribute('data-title'));
            assert.equal(await page.locator('#player-queue').textContent(), (sources.indexOf(initialSource) + 1) + '/' + sources.length);
            assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /Song \d+ of \d+, ordered library/);
            assert.equal(await page.locator('#player-artwork').getAttribute('src'),
                await selected.evaluate(button => button.closest('.song-card').querySelector('.song-front img').src));
            const activate = async control => {
                if (gesture === 'keyboard') {
                    await control.focus();
                    await page.keyboard.press('Enter');
                } else if (gesture === 'touch') await control.tap();
                else await control.click();
            };
            await activate(gesture !== 'keyboard' && target.startsWith('#') ? button.locator('svg') : button);
            await page.waitForFunction(() => {
                const audio = document.querySelector('audio');
                return !audio.paused && audio.currentTime > .15;
            }, null, {timeout: 30000});
            const before = await page.locator('audio').evaluate(audio => audio.currentTime);
            await page.waitForFunction(time => document.querySelector('audio').currentTime > time + .15, before);
            assert.equal(await page.locator('#player-play').getAttribute('aria-label'), 'Pause');
            assert.equal(await page.locator('audio').count(), 1);
            assert(await page.locator('audio').evaluate(audio => !audio.muted && audio.volume === 1));
            if (target === '#player-play') {
                assert.equal(await page.locator('audio').getAttribute('src'), initialSource, 'First global Play starts the preselected song');
                assert.equal(await page.evaluate(() => window.initialPlayCalls), 1, 'One gesture makes one play request');
            }
            console.log(JSON.stringify({media: realMedia ? 'real GCS' : 'fixture', gesture, target,
                firstInteraction: true, audible: true, before,
                after: await page.locator('audio').evaluate(audio => audio.currentTime)}));
            if (realMedia) {
                const initial = await page.locator('audio').getAttribute('src');
                if (target === '#play-all') {
                    await page.locator('audio').evaluate(audio => { audio.currentTime = audio.duration - .1; });
                    await page.waitForFunction(source => document.querySelector('audio').getAttribute('src') !== source, initial);
                } else if (target === '#shuffle') await activate(page.locator('#player-next'));
                else await activate(page.locator('.open-player').nth((sources.indexOf(initial) + 1) % sources.length));
                await page.waitForFunction(source => {
                    const audio = document.querySelector('audio');
                    return audio.getAttribute('src') !== source && !audio.paused && audio.currentTime > .15;
                }, initial, {timeout: 30000});
                assert.equal(await page.locator('audio').count(), 1);
                if (target === '#shuffle') {
                    await activate(page.locator('#player-previous'));
                    await page.waitForFunction(source => {
                        const audio = document.querySelector('audio');
                        return audio.getAttribute('src') === source && audio.currentTime > .15;
                    }, initial);
                }
                console.log(JSON.stringify({media: 'real GCS', gesture, target,
                    switchedWithAdvancingTime: true, engineCount: 1}));
            }
        } finally { await context.close(); }
    };
    if (realMedia) {
        for (const entry of cases) await run(entry);
    } else {
        await Promise.all(cases.filter(([, target]) => target === '#player-play').map(run));
        await Promise.all(cases.filter(([, target]) => target !== '#player-play').map(run));
    }
}

async function collapsedPlayer(browser, base) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
    try {
        const page = await context.newPage();
        await page.addInitScript(() => { Math.random = () => 0; });
        await page.route('https://storage.googleapis.com/**', route =>
            route.fulfill({contentType: 'audio/wav', body: audioFixture()}));
        await page.goto(base + '/word-made-fire/');
        const player = page.locator('#global-player'), toggle = page.locator('#player-size');
        const audio = page.locator('audio'), play = page.locator('#player-play');
        await toggle.waitFor({state: 'visible'});
        const identity = await audio.elementHandle(), source = await audio.getAttribute('src');
        const queue = await page.locator('#player-queue').textContent();
        const expandedHeight = (await player.boundingBox()).height;
        await toggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        assert(await toggle.evaluate(element => element === document.activeElement && element.matches(':focus-visible')));
        assert(await audio.evaluate(element => element.paused && element.currentTime === 0));
        await page.keyboard.press('Tab');
        assert(await play.evaluate(element => element === document.activeElement), 'Hidden controls leave the compact tab order');
        await page.keyboard.press('Space');
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        await audio.evaluate(element => { element.loop = true; });
        for (const viewport of [{width: 320, height: 740}, {width: 390, height: 844},
            {width: 844, height: 390}, {width: 1280, height: 850}]) {
            await page.setViewportSize(viewport);
            await page.waitForFunction(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--player-height')) ===
                Math.ceil(document.querySelector('#global-player').getBoundingClientRect().height));
            const box = await player.boundingBox();
            assert(box.height <= 60 && box.height < expandedHeight, 'Collapsed dock is a thin bar: ' + JSON.stringify({viewport, height: box.height}));
            assert.equal(box.y + box.height, viewport.height, 'Compact dock stays on the bottom edge');
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            assert.equal(await player.locator('button:visible').count(), 2, 'Only song/expand and play/pause remain');
            for (const control of [toggle, play]) {
                const bounds = await control.boundingBox();
                assert(bounds.height >= 44 && bounds.width >= 44, 'Compact controls retain touch targets');
            }
            assert(await page.locator('#player-compact-progress').isVisible());
            assert(!await page.locator('#player-artwork').isVisible());
            assert(!await page.locator('#player-reference').isVisible());
            assert(!await page.locator('#player-queue').isVisible());
            assert.equal(await audio.getAttribute('src'), source);
            assert.equal(await page.locator('#player-queue').textContent(), queue);
            assert(await audio.evaluate((element, original) => element === original && !element.paused, identity));
        }
        await page.waitForFunction(() => document.querySelector('#player-compact-progress').value > .1);
        await play.tap();
        assert(await audio.evaluate(element => element.paused));
        const position = await audio.evaluate(element => element.currentTime);
        await toggle.tap();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        assert(await page.locator('#player-volume-toggle').isVisible());
        assert(await page.locator('#player-seek').isVisible());
        assert(await audio.evaluate((element, time) => element.paused && element.currentTime === time, position));
        await page.locator('#player-volume-toggle').tap();
        await page.locator('#player-size').tap();
        assert.equal(await page.locator('#player-volume-toggle').getAttribute('aria-expanded'), 'false', 'Collapse dismisses open disclosures');
        await audio.evaluate(element => element.dispatchEvent(new Event('ended')));
        await page.waitForFunction(original => document.querySelector('audio').getAttribute('src') !== original, source);
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'Queue advancement preserves compact mode');
        await page.evaluate(() => playbackFailure('Audio unavailable.'));
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'Errors reveal recovery controls');
        assert(await page.locator('#player-retry').isVisible());
        assert(await page.getByRole('status').filter({hasText: 'Audio unavailable.'}).isVisible());
    } finally { await context.close(); }
}

async function initialPlayableSelection(browser, base) {
    await Promise.all([false, true].map(async empty => {
        const context = await browser.newContext({reducedMotion: 'reduce'});
        try {
            const page = await context.newPage();
            await page.addInitScript(() => { Math.random = () => .5; });
            await page.route('**/word-made-fire/', async route => {
                const response = await route.fetch();
                const html = await response.text();
                await route.fulfill({response, body: html.replace(empty ? /data-audio-url=/g : /data-audio-url=/,
                    'data-unavailable-audio-url=')});
            });
            await page.goto(base + '/word-made-fire/');
            await page.waitForFunction(() => !document.querySelector('#song-filters').hidden);
            const playable = await page.locator('[data-audio-url]').evaluateAll(buttons => buttons.map(button => button.dataset.audioUrl));
            const audio = page.locator('audio');
            assert.equal(await audio.getAttribute('src'), empty ? null : playable[Math.floor(.5 * playable.length)],
                'Initialization samples only playable entries and tolerates an empty playable catalog');
            assert(await audio.evaluate(element => element.paused && element.currentTime === 0));
            assert.equal(await page.locator('#player-play').isDisabled(), empty);
        } finally { await context.close(); }
    }));
}

async function queueJourney(browser, base) {
    const context = await browser.newContext({reducedMotion: 'reduce'});
    try {
        const page = await context.newPage();
        let release;
        const pending = new Promise(resolve => { release = resolve; });
        let hold = true;
        await page.route('https://storage.googleapis.com/**', async route => {
            if (hold) await pending;
            await route.fulfill({contentType: 'audio/wav', body: audioFixture()});
        });
        // Deterministic entropy makes a non-catalog shuffle reproducible.
        await page.addInitScript(() => { Math.random = () => .25; });
        await page.goto(base + '/word-made-fire/');
        const sources = await page.locator('[data-audio-url]').evaluateAll(buttons => buttons.map(button => button.dataset.audioUrl));
        const audio = page.locator('audio');
        const play = page.locator('#player-play');
        await page.locator('#play-all').click();
        await page.waitForFunction(() => !document.querySelector('audio').paused);
        assert.equal(await page.locator('#player-status').textContent(), 'Loading audio...');
        assert.equal(await play.getAttribute('aria-label'), 'Play', 'Pending play is not playback success');
        assert.equal(await page.locator('[data-effect="emberline"]').getAttribute('data-running'), 'false',
            'Pending play does not animate the player');
        assert.equal(await page.locator('.open-player').first().getAttribute('aria-label'),
            'Play: ' + await page.locator('.open-player').first().getAttribute('data-title'));
        hold = false;
        release();
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        assert.equal(await audio.getAttribute('src'), sources[0]);
        await audio.evaluate(element => { element.currentTime = element.duration - .05; });
        await page.waitForFunction(source => document.querySelector('audio').getAttribute('src') === source, sources[1]);
        assert.equal(await page.locator('#player-queue').textContent(), '2/14');
        assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /Song 2 of 14, ordered library/);
        await page.locator('#player-previous').click();
        assert.equal(await audio.getAttribute('src'), sources[0]);
        await page.locator('#shuffle').click();
        const preserved = await page.evaluate(() => ({current, queue: [...queue], queueMode, source: audio.src}));
        await page.evaluate(() => initializeSelection());
        assert.deepEqual(await page.evaluate(() => ({current, queue: [...queue], queueMode, source: audio.src})), preserved,
            'Initialization preserves an established selection and shuffled queue');
        const shuffled = [];
        for (let index = 0; index < sources.length; index++) {
            await page.waitForFunction(() => document.querySelector('audio').currentTime > .01);
            shuffled.push(await audio.getAttribute('src'));
            assert.equal(await page.locator('#player-queue').textContent(), (index + 1) + '/14');
            assert.match(await page.locator('#player-queue').getAttribute('aria-label'), new RegExp('Song ' + (index + 1) + ' of 14, shuffled library'));
            if (index < sources.length - 1) await page.locator('#player-next').click();
        }
        assert.deepEqual([...shuffled].sort(), [...sources].sort(), 'Shuffle includes all songs exactly once');
        assert.notDeepEqual(shuffled, sources, 'Shuffle changes library order');
        assert(await page.locator('#player-next').isDisabled());
        await audio.evaluate(element => { element.currentTime = element.duration - .05; });
        await page.locator('#player-status').filter({hasText: 'End of library'}).waitFor();
        await page.locator('#player-previous').click();
        assert.equal(await audio.getAttribute('src'), shuffled.at(-2), 'Previous follows shuffled history');
        await page.locator('#player-next').click();
        assert.equal(await audio.getAttribute('src'), shuffled.at(-1), 'Next follows shuffled queue');
        await page.locator('.open-player').nth(sources.indexOf(shuffled.at(-1))).click();
        assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /shuffled library/, 'Current card toggle preserves queue');
        const other = sources.findIndex(source => source !== shuffled.at(-1));
        await page.locator('.open-player').nth(other).click();
        assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /ordered library/);
        await page.locator('#player-next').click();
        assert.equal(await audio.getAttribute('src'), sources[other + 1], 'Different card restores canonical navigation');

        await page.evaluate(() => {
            HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Gesture blocked', 'NotAllowedError'));
        });
        await page.locator('#play-all').click();
        await page.locator('#player-status').filter({hasText: 'Playback blocked'}).waitFor();
        assert(await page.locator('#player-retry').isVisible());
        assert.equal(await play.getAttribute('aria-label'), 'Play');
        await page.reload();
        // Rejection from a superseded request must not overwrite the next song.
        await page.evaluate(() => {
            const original = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                HTMLMediaElement.prototype.play = original;
                return new Promise((resolve, reject) => {
                    window.rejectSupersededPlay = () => reject(new DOMException('Superseded', 'AbortError'));
                });
            };
        });
        await page.locator('#play-all').click();
        await page.locator('#player-next').click();
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        await page.evaluate(() => window.rejectSupersededPlay());
        assert.equal(await page.locator('#player-status').textContent(), 'Playing');
        assert(!await page.locator('#player-retry').isVisible());
    } finally { await context.close(); }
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
        assert(!/\bowner(?:[- ](?:supplied|provided|requested))?\b/i.test(await page.locator('body').textContent()),
            'Public listening copy uses useful source wording, not ownership jargon');
        assert(!/\boriginal brief\b/i.test(await page.locator('body').textContent()),
            'Public listening copy does not expose intake terminology');
        assert.equal(await page.locator('.fire-lead').innerText(), 'Ancient words. Fresh beats.');
        assert.equal(await page.locator('audio').count(), 1, 'One page-global playback engine');
        assert.equal(await page.locator('.song-card audio, iframe, video').count(), 0, 'No card-owned media');
        const initialSource = await page.locator('audio').getAttribute('src');
        assert(initialSource, 'Initial playable source is selected');
        assert(await page.locator('audio').evaluate(audio => audio.paused && audio.currentTime === 0), 'Initial selection stays paused');
        assert.equal(providerRequests.length, 0, 'Provider is not contacted before Play');
        assert.equal(mediaRequests.length, 0, 'Preload none does not fetch the preselected media before Play');
        await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
        const records = await page.locator('.song-card').evaluateAll(cards => cards.map(card => ({
            references: JSON.parse(card.dataset.references), styles: JSON.parse(card.dataset.styles),
            audio: card.querySelector('[data-audio-url]')?.dataset.audioUrl,
            id: card.querySelector('[data-audio-url]')?.dataset.songId,
            version: card.querySelector('[data-audio-url]')?.dataset.audioVersion,
            source: card.querySelector('h3 a').href
        })));
        for (const record of records) {
            const delivered = require('../word-made-fire/delivery.json').songs.find(song => song.sunoId === record.id);
            assert.equal(record.version, delivered.sha256);
            assert.equal(record.audio, catalog.audioUrl(record.id, delivered.sha256), 'Every playback/Open MP3 URL bypasses cached original bytes');
        }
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

        await page.setViewportSize({width: 844, height: 390});
        await page.evaluate(() => {
            history.replaceState(null, '', '#library');
            window.dispatchEvent(new PopStateEvent('popstate'));
            updateControls();
            initializeSelection();
        });
        assert.equal(await page.locator('audio').getAttribute('src'), initialSource, 'Filters, render, resize and route updates preserve selection');
        assert(await page.locator('audio').evaluate(audio => audio.paused && audio.currentTime === 0));
        await page.setViewportSize(mobile ? {width: 390, height: 844} : {width: 1280, height: 850});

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
        const transport = page.getByRole('region', {name: 'Library player'});
        const audio = page.locator('#library-audio');
        const identity = await audio.elementHandle();
        const globalPlay = page.locator('#player-play');
        const seekControl = page.getByRole('slider', {name: 'Seek', exact: true});
        await card.getByRole('button', {name: /^Play:/}).focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        assert.equal(await audio.getAttribute('src'), selected.audio);
        assert.equal(await audio.getAttribute('preload'), 'none');
        assert.equal(await audio.getAttribute('autoplay'), null);
        assert.equal(await page.locator('#player-title').textContent(), await card.locator('.open-player').getAttribute('data-title'));
        assert.equal(await page.locator('#player-reference').textContent(), selected.references.map(catalog.referenceLabel).join('; '));
        assert.equal(await page.locator('#player-artwork').getAttribute('src'), await card.locator('.song-front img').evaluate(image => image.src));
        assert.equal(await card.locator('.open-player').getAttribute('aria-current'), 'true');
        assert.equal(await card.locator('.open-player').getAttribute('aria-label'), 'Pause: ' + await card.locator('.open-player').getAttribute('data-title'));
        await globalPlay.focus();
        await audio.evaluate(element => {
            // Observe within the click task, before the queued media pause event.
            document.querySelector('#player-play').addEventListener('click', () => {
                window.pauseSnapshot = {paused: element.paused,
                    label: document.querySelector('.open-player[aria-current]').getAttribute('aria-label')};
            }, {once: true});
        });
        await page.keyboard.press('Space');
        assert(await audio.evaluate(element => element.paused), 'Keyboard pauses global audio');
        assert.equal(await card.locator('.open-player').getAttribute('aria-label'), 'Play: ' + await card.locator('.open-player').getAttribute('data-title'));
        assert.deepEqual(await page.evaluate(() => window.pauseSnapshot),
            {paused: true, label: 'Play: ' + await card.locator('.open-player').getAttribute('data-title')},
            'Pause and card label agree synchronously, without awaiting the pause event');
        await page.keyboard.press('Space');
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        await page.keyboard.press('Space');
        await seekControl.focus();
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => Math.abs(document.querySelector('audio').currentTime - .1) < .05);
        assert.match(await seekControl.getAttribute('aria-valuetext'), /0:00 of 0:04/);
        await page.keyboard.press('End');
        await page.waitForFunction(() => document.querySelector('audio').currentTime >= 3.9);
        assert.equal(await page.locator('#player-duration').textContent(), '0:04');
        await page.keyboard.press('Home');
        const volumeControl = page.getByRole('slider', {name: 'Volume', exact: true});
        const volumeToggle = page.locator('#player-volume-toggle');
        const more = page.locator('#player-more');
        assert(!await volumeControl.isVisible(), 'Volume adjustment starts collapsed');
        assert(!await page.locator('#player-mp3').isVisible(), 'Source actions start collapsed');
        await volumeToggle.hover();
        assert(!await volumeControl.isVisible(), 'Hover alone does not open adjustment');
        await volumeToggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await volumeToggle.getAttribute('aria-expanded'), 'true');
        assert(await volumeControl.evaluate(element => element === document.activeElement), 'Opening volume focuses its slider');
        await volumeControl.focus();
        await page.keyboard.press('Home');
        assert.equal(await audio.evaluate(element => element.volume), 0);
        await page.getByRole('button', {name: 'Unmute', exact: true}).click();
        await volumeControl.press('Escape');
        assert(!await volumeControl.isVisible());
        assert(await volumeToggle.evaluate(element => element === document.activeElement), 'Escape returns focus to volume icon');
        await volumeToggle.tap();
        await more.tap();
        assert(!await volumeControl.isVisible(), 'Opening actions dismisses volume');
        assert.equal(await more.getAttribute('aria-expanded'), 'true');
        assert.equal(await page.locator('#player-mp3').getAttribute('href'), selected.audio);
        assert.equal(await page.locator('#player-mp3').getAttribute('download'), null, 'Open MP3 remains navigation, not a new download operation');
        assert.equal(await page.locator('#player-source').getAttribute('href'), selected.source);
        await page.keyboard.press('Escape');
        assert(await more.evaluate(element => element === document.activeElement), 'Escape returns focus to overflow icon');
        await more.click();
        await page.locator('#player-reference').click();
        assert(!await page.locator('#player-source').isVisible(), 'Outside click dismisses overflow');
        assert(await more.evaluate(element => element === document.activeElement), 'Nonfocusable outside click returns focus');
        await more.click();
        await page.keyboard.press('Tab');
        assert(await page.locator('#player-source').evaluate(element => element === document.activeElement), 'Tab reaches the second source action');
        await page.keyboard.press('Tab');
        assert(!await page.locator('#player-source').isVisible(), 'Tab leaving the panel dismisses it without trapping focus');
        assert(await audio.evaluate(element => element.volume === 1 && !element.muted));
        await volumeToggle.click();
        await volumeControl.focus();
        await page.keyboard.press('ArrowLeft');
        assert.equal(await audio.evaluate(element => element.volume), .95);
        await page.getByRole('button', {name: 'Mute', exact: true}).click();
        assert(await audio.evaluate(element => element.muted));
        await page.getByRole('button', {name: 'Unmute', exact: true}).click();
        await globalPlay.click();
        await card.locator('.song-cover').tap();
        await card.locator('.song-cover').tap();
        await page.emulateMedia({reducedMotion: 'reduce'});
        assert(await audio.evaluate((element, original) => element === original && !element.paused, identity), 'Closing notes and reduced motion preserve playback');
        await reset();
        await book.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        assert(await audio.evaluate((element, original) => element === original, identity), 'Matching filter preserves player');
        await reset();
        assert.equal(providerRequests.length, 0, 'Playback never needs Suno iframes');
        assert(mediaRequests.length > 0, 'Playback requests media');
        await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', {
            origin: 'https://suno.com', data: {type: 'playing', playing: true}
        })));
        assert.equal(await page.locator('.playing, [data-playing="true"], .fire-ambience').count(), 0, 'Unverified messages cannot claim playback');
        await query.fill('no-matching-book');
        assert(await audio.evaluate((element, original) => element === original && !element.paused, identity), 'Filtering out preserves playback and engine identity');
        assert(await transport.isVisible(), 'Now playing remains visible with no matching cards');
        assert.equal(await page.locator('#player-title').textContent(), await card.locator('.open-player').getAttribute('data-title'));
        await page.getByRole('button', {name: 'Next song', exact: true}).click();
        assert.equal(await audio.getAttribute('src'), records[1].audio, 'Next follows full catalog even when filtered out');
        await page.getByRole('button', {name: 'Previous song', exact: true}).click();
        assert.equal(await audio.getAttribute('src'), records[0].audio);
        assert(await page.getByRole('button', {name: 'Previous song', exact: true}).isDisabled());
        await reset();
        assert.equal(await audio.getAttribute('src'), selected.audio, 'Reset leaves current song unchanged');
        await filterToggle.click();

        const second = page.locator('.song-card').nth(1);
        await second.locator('.open-player').click();
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        assert.equal(await page.locator('audio').count(), 1);
        assert(await audio.evaluate((element, original) => element === original, identity), 'Switching songs reuses the same engine');
        assert.equal(await card.locator('.open-player').getAttribute('aria-current'), null);
        assert.equal(await second.locator('.open-player').getAttribute('aria-current'), 'true');
        await audio.evaluate(element => { element.currentTime = element.duration - .1; });
        await page.waitForFunction(expected => document.querySelector('audio').getAttribute('src') === expected, records[2].audio);
        await page.locator('.song-card').last().locator('.open-player').click();
        await page.waitForFunction(() => document.querySelector('audio').readyState >= 1);
        assert(await page.getByRole('button', {name: 'Next song', exact: true}).isDisabled());
        await audio.evaluate(element => { element.currentTime = element.duration - .1; });
        await page.locator('#player-status').filter({hasText: 'End of library'}).waitFor();
        assert(await audio.evaluate(element => element.ended && element.paused));
        assert.equal(await globalPlay.getAttribute('aria-label'), 'Play');
        await globalPlay.click();
        await page.waitForFunction(() => !document.querySelector('audio').paused && document.querySelector('audio').currentTime < 2);
        await globalPlay.click();

        for (const viewport of [{width: 320, height: 740}, {width: 568, height: 320}, {width: 844, height: 390}, {width: 1280, height: 850}]) {
            await page.setViewportSize(viewport);
            await page.locator('.fire-footer a').scrollIntoViewIfNeeded();
            await page.waitForFunction(() => {
                const player = document.querySelector('#global-player').getBoundingClientRect();
                return parseFloat(getComputedStyle(document.body).paddingBottom) >= player.height;
            });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Player fits viewport');
            assert(await page.locator('.fire-footer a').evaluate(element =>
                element.getBoundingClientRect().bottom <= document.querySelector('#global-player').getBoundingClientRect().top
            ), 'Reserved player space keeps footer reachable');
            assert(await transport.evaluate(element => {
                const visible = element.cloneNode(true);
                visible.querySelectorAll('.sr-only, [hidden]').forEach(node => node.remove());
                return !/Playing|Paused|Library order/.test(visible.textContent);
            }), 'No redundant visible playback or ordering text');
            assert(await page.locator('#player-queue').evaluate(element =>
                element.parentElement.contains(document.querySelector('#player-title')) &&
                element.getBoundingClientRect().right <= innerWidth), 'Queue count wraps beside the top song title');
            for (const control of ['#player-play', '#player-previous', '#player-next', '#player-volume-toggle', '#player-more', '#player-mute', '#player-seek', '#player-volume', '#player-mp3', '#player-source']) {
                await exposePlayerControl(page, control);
                assert(await page.locator(control).evaluate(element => {
                    const box = element.getBoundingClientRect();
                    return box.height >= 44 && box.width >= 44 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
                }), 'Accessible touch control: ' + control);
            }
            await page.keyboard.press('Escape');
            for (const control of ['#play-all', '#shuffle']) {
                const button = page.locator(control);
                const name = control === '#play-all' ? 'Play All' : 'Shuffle';
                assert.equal(await page.getByRole('button', {name, exact: true}).count(), 1);
                assert.equal(await button.getAttribute('title'), name);
                assert.equal((await button.innerText()).trim(), '', 'Icon-only library action: ' + control);
                assert(await button.locator('svg').isVisible(), 'Visible library action icon: ' + control);
                await button.focus();
                await page.keyboard.press('Tab');
                await page.keyboard.press('Shift+Tab');
                assert(await button.evaluate(element => {
                    const style = getComputedStyle(element);
                    return element.matches(':focus-visible') && style.outlineStyle !== 'none' &&
                        parseFloat(style.outlineWidth) >= 2 && style.outlineColor !== style.backgroundColor;
                }), 'Visible keyboard focus: ' + control);
                assert(await page.locator(control).evaluate(element => {
                    const box = element.getBoundingClientRect();
                    return box.height >= 44 && box.width >= 44 && box.left >= 0 && box.right <= innerWidth;
                }), 'Accessible library action: ' + control);
            }
        }
        await page.setViewportSize(mobile ? {width: 390, height: 844} : {width: 1280, height: 850});
        await card.locator('.open-player').click();
        await page.getByRole('button', {name: 'Next song', exact: true}).click();
        await page.getByRole('button', {name: 'Previous song', exact: true}).click();
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        assert(!await retryVisible(), 'Rapid source changes do not produce a stale failure');
        async function retryVisible() { return page.locator('#player-retry').isVisible(); }
        mediaFails = true;
        await page.getByRole('button', {name: 'Next song', exact: true}).click();
        await page.locator('#player-status').filter({hasText: 'Audio unavailable'}).waitFor();
        assert(await page.locator('#player-status').evaluate(element => !element.classList.contains('sr-only')), 'Playback failures remain visible');
        await more.click();
        assert(await page.getByRole('link', {name: 'Open MP3', exact: true}).isVisible());
        assert.equal(await page.getByRole('link', {name: 'Listen on Suno', exact: true}).getAttribute('href'), records[1].source);
        await page.setViewportSize({width: 568, height: 320});
        await openFilters();
        await book.getByRole('radio', {name: 'James', exact: true}).locator('..').tap();
        assert(await book.getByRole('radio', {name: 'James', exact: true}).isChecked(), 'Failure-state narrow landscape leaves touch filters usable');
        assert(await page.locator('#player-retry').isVisible(), 'Filtering preserves playback failure and retry');
        assert(await panel.evaluate(element =>
            element.getBoundingClientRect().bottom <= document.querySelector('#global-player').getBoundingClientRect().top
        ), 'Error player does not overlap filter panel');
        await reset();
        await filterToggle.click();
        await page.setViewportSize(mobile ? {width: 390, height: 844} : {width: 1280, height: 850});
        mediaFails = false;
        await page.getByRole('button', {name: 'Retry playback', exact: true}).click();
        await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
        assert(!await retryVisible(), 'Retry recovers playback');
        mediaFails = true;
        await page.getByRole('button', {name: 'Previous song', exact: true}).click();
        await page.locator('#player-status').filter({hasText: 'Audio unavailable'}).waitFor();
        const fallback = page.getByRole('link', {name: 'Listen on Suno', exact: true});
        await more.click();
        assert.equal(await fallback.getAttribute('href'), selected.source);
        await fallback.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(selected.source);
        assert.equal(providerRequests.at(-1), selected.source, 'Failure fallback navigates to the original recording');
        mediaFails = false;
        await page.goBack();
        assert.equal(await page.locator('audio').count(), 1);
        assert(await audio.evaluate(element => element.paused), 'Document navigation does not promise persistent playback');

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

async function emberlineJourney(browser, base) {
    const context = await browser.newContext({reducedMotion: 'no-preference', hasTouch: true});
    try {
        const page = await context.newPage();
        await page.addInitScript(() => {
            window.firePlayRequests = 0;
            const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function (...args) {
                window.firePlayRequests++;
                return play.apply(this, args);
            };
        });
        await page.route('https://storage.googleapis.com/**', route =>
            route.fulfill({contentType: 'audio/wav', body: audioFixture()}));
        await page.goto(base + '/word-made-fire/');
        const scene = page.locator('[data-effect="emberline"]');
        const audio = page.locator('audio');
        const state = () => scene.evaluate(element => ({
            time: element.motionState.time, pixels: element.querySelector('canvas').toDataURL()
        }));
        const frozen = async () => {
            await page.waitForFunction(() => document.querySelector('[data-effect="emberline"]').dataset.running === 'false');
            // Layout/ResizeObserver delivery and its same-clock redraw precede the baseline.
            await scene.evaluate(element => new Promise(resolve => {
                const observer = new ResizeObserver(() => {
                    observer.disconnect();
                    requestAnimationFrame(() => resolve());
                });
                observer.observe(element);
                observer.observe(document.querySelector('#global-player'));
            }));
            const before = await state();
            await page.waitForTimeout(120);
            assert.deepEqual(await state(), before, 'Inactive player freezes its clock and pixels');
        };
        const active = () => page.waitForFunction(() => {
            const scene = document.querySelector('[data-effect="emberline"]');
            const audio = document.querySelector('audio');
            return scene.dataset.running === 'true' && !audio.paused && audio.currentTime > .1;
        });
        const ribbonGeometry = async () => {
            const geometry = await scene.evaluate(element => {
                const canvas = element.querySelector('canvas'), ctx = canvas.getContext('2d');
                const box = canvas.getBoundingClientRect();
                const scale = canvas.width / box.width;
                const dock = document.querySelector('#global-player').getBoundingClientRect();
                const columns = [];
                for (let x = 12; x < box.width - 12; x += 12) columns.push(Math.floor(x * scale));
                const frames = [];
                for (let time = 0; time <= 4000; time += 500) {
                    element.motionState.renderer.render(time);
                    const height = Math.min(canvas.height, Math.ceil(36 * scale));
                    const {data} = ctx.getImageData(0, 0, canvas.width, height);
                    frames.push(columns.map(x => {
                        let strongest = 0, crest = 0;
                        for (let y = 0; y < height; y++) {
                            const index = (y * canvas.width + x) * 4;
                            const strength = data[index + 1] * data[index + 3];
                            if (strength > strongest) { strongest = strength; crest = y / scale; }
                        }
                        return crest;
                    }));
                }
                element.motionState.renderer.render(element.motionState.time);
                const excursions = columns.map((_, index) => {
                    const ys = frames.map(frame => frame[index]);
                    return Math.max(...ys) - Math.min(...ys);
                }).sort((a, b) => a - b);
                const ys = frames.flat();
                return {median: excursions[Math.floor(excursions.length / 2)],
                    min: Math.min(...ys), max: Math.max(...ys), offset: box.y - dock.y};
            });
            console.log(JSON.stringify({check: 'rasterized ribbon CSS geometry', geometry}));
            // Original A measured about 10px median excursion and -11..+7px around the dock.
            assert(geometry.median >= 8, 'Thin ribbon must visibly undulate, not merely change pixels');
            assert(geometry.min + geometry.offset < -7 && geometry.max + geometry.offset > 4,
                'Ribbon crests cross the dock edge like original A');
            assert(geometry.min >= 3, 'Crests retain canvas headroom instead of clipping at its top');
        };
        await page.waitForFunction(() => document.querySelector('[data-effect="emberline"]').motionState.ready);
        await frozen();
        const delayed = await scene.evaluate(element => new Promise(resolve => {
            requestAnimationFrame(() => {
                const canvas = element.querySelector('canvas');
                const snapshot = () => ({
                    time: element.motionState.time, pixels: canvas.toDataURL(),
                    height: canvas.height, sceneHeight: element.getBoundingClientRect().height,
                    dockHeight: document.querySelector('#global-player').getBoundingClientRect().height
                });
                const before = snapshot();
                document.querySelector('audio').dispatchEvent(new Event('waiting'));
                // Force the new loading-status layout before the native resize delivery.
                const pending = snapshot();
                requestAnimationFrame(() => resolve({before, pending, settled: snapshot()}));
            });
        }));
        assert(delayed.pending.dockHeight > delayed.before.dockHeight, 'Visible loading feedback grows the dock');
        assert(delayed.pending.sceneHeight > delayed.before.sceneHeight, 'Dock growth resizes the Emberline scene');
        assert.equal(delayed.pending.height, delayed.before.height, 'Canvas resize is deferred until observer delivery');
        assert.equal(delayed.pending.pixels, delayed.before.pixels, 'Pre-delivery canvas still contains the old geometry');
        assert(delayed.settled.height > delayed.pending.height, 'Native resize delivery updates the backing canvas');
        assert.equal(delayed.settled.time, delayed.before.time, 'Geometry redraw does not advance the inactive clock');
        assert.notEqual(delayed.settled.pixels, delayed.before.pixels, 'Same-clock geometry redraw changes full canvas pixels');
        console.log(JSON.stringify({check: 'deferred loading geometry redraw', time: delayed.settled.time,
            beforeHeight: delayed.before.height, pendingHeight: delayed.pending.height, settledHeight: delayed.settled.height}));
        await frozen();
        await audio.evaluate(element => element.dispatchEvent(new Event('pause')));
        await frozen();
        await page.locator('#play-all').click();
        await active();
        await audio.evaluate(element => { element.loop = true; });
        const before = await state();
        await page.waitForFunction(time => document.querySelector('[data-effect="emberline"]').motionState.time > time + 100, before.time);
        assert.notEqual((await state()).pixels, before.pixels, 'Real advancing audio animates the edge and particles');
        await ribbonGeometry();
        assert(await scene.evaluate(element => {
            const canvas = element.querySelector('canvas'), ctx = canvas.getContext('2d');
            const {data, width, height} = ctx.getImageData(0, 0, canvas.width, canvas.height);
            let points = 0;
            for (let y = Math.floor(height * .55); y < height; y++) for (let x = 0; x < width; x++) {
                const index = (y * width + x) * 4;
                if (data[index] > 170 && data[index + 1] > 95 && data[index + 3] > 35) points++;
            }
            return points > 30;
        }), 'Visible warm point particles populate the lower interior, not only the top edge');
        const mobileHeights = new Map([[320, 190], [390, 175], [568, 112], [844, 112]]);
        const identity = await audio.elementHandle();
        const source = await audio.getAttribute('src');
        const compactMotion = async viewport => {
            const player = page.locator('#global-player'), toggle = page.locator('#player-size');
            const activate = control => viewport.width === 390 ? control.tap() : control.click();
            const renderer = await scene.evaluateHandle(element => element.motionState.renderer);
            const canvas = await scene.locator('canvas').elementHandle();
            const playRequests = await page.evaluate(() => window.firePlayRequests);
            await activate(toggle);
            await player.evaluate(element => new Promise(resolve => {
                const observer = new ResizeObserver(() => {
                    observer.disconnect();
                    requestAnimationFrame(resolve);
                });
                observer.observe(element);
            }));
            const box = await player.boundingBox();
            assert.equal(box.height, 56, 'Animated compact player retains its 56px geometry');
            const clip = {x: 0, y: box.y - 20, width: viewport.width, height: box.height + 20};
            const capture = name => page.screenshot({
                clip, path: path.join(repo, '.tmp', 'browser-check', `fire-collapsed-${viewport.width}-${name}.png`)
            });
            const before = await capture('before');
            const time = await scene.evaluate(element => element.motionState.time);
            await page.waitForFunction(time =>
                document.querySelector('[data-effect="emberline"]').motionState.time > time + 200, time);
            const after = await capture('after');
            const interiorRight = (await page.locator('#player-play').boundingBox()).x - 8;
            const pixels = await page.evaluate(async ({images, interiorRight}) => {
                const frames = await Promise.all(images.map(async image => {
                    const bytes = Uint8Array.from(atob(image), character => character.charCodeAt(0));
                    const bitmap = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
                    const canvas = document.createElement('canvas');
                    canvas.width = bitmap.width;
                    canvas.height = bitmap.height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(bitmap, 0, 0);
                    bitmap.close();
                    return ctx.getImageData(0, 0, canvas.width, canvas.height);
                }));
                // Sample composited output away from text, controls and the progress line.
                return [[0, 17], [58, 69]].map(([top, bottom]) => {
                    let warm = 0, changed = 0;
                    for (let y = top; y < bottom; y++) for (let x = 16; x < interiorRight; x++) {
                        const index = (y * frames[0].width + x) * 4;
                        if (frames.some(frame => frame.data[index] > 140 && frame.data[index + 1] > 60 &&
                            frame.data[index] > frame.data[index + 1] * 1.1 &&
                            frame.data[index + 1] > frame.data[index + 2] * 1.2)) {
                            warm++;
                            if ([0, 1, 2].some(channel =>
                                Math.abs(frames[0].data[index + channel] - frames[1].data[index + channel]) > 12)) changed++;
                        }
                    }
                    return {warm, changed};
                });
            }, {images: [before, after].map(image => image.toString('base64')), interiorRight});
            console.log(JSON.stringify({check: 'visible collapsed edge and interior motion', viewport, pixels}));
            assert(pixels[0].warm > 20 && pixels[0].changed > 10, 'Composited compact fiery edge visibly moves');
            assert(pixels[1].warm > 2 && pixels[1].changed > 2, 'Composited compact interior embers visibly drift');
            await active();
            assert(await audio.evaluate((element, original) =>
                element === original && !element.paused, identity), 'Collapse retains the playing audio engine');
            assert.equal(await page.evaluate(() => window.firePlayRequests), playRequests, 'Collapse makes no new playback request');
            assert.equal(await audio.getAttribute('src'), source);
            assert(await scene.evaluate((element, original) => element.motionState.renderer === original, renderer),
                'Collapse retains the shared renderer');
            assert(await scene.locator('canvas').evaluate((element, original) => element === original, canvas),
                'Collapse retains the original canvas');
            assert(await scene.evaluate(element => {
                const canvas = element.querySelector('canvas'), box = element.getBoundingClientRect();
                return Math.abs(canvas.width / canvas.height - box.width / box.height) < .1;
            }), 'Native resize synchronizes the compact backing canvas');
            await activate(page.locator('#player-play'));
            await frozen();
            const paused = await audio.evaluate(element => element.currentTime);
            await activate(toggle);
            await frozen();
            await activate(toggle);
            await frozen();
            assert(await audio.evaluate((element, time) => element.paused && element.currentTime === time, paused),
                'Paused expand/collapse neither autoplays nor seeks');
            assert.equal(await page.evaluate(() => window.firePlayRequests), playRequests, 'Paused size changes make no playback request');
            await activate(page.locator('#player-play'));
            await active();
            await page.emulateMedia({reducedMotion: 'reduce'});
            await frozen();
            assert.equal(await scene.locator('canvas').evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
            assert(await audio.evaluate(element => !element.paused), 'Compact reduced motion preserves playback');
            assert.deepEqual(await player.boundingBox(), box, 'Compact fallback keeps its geometry');
            await page.emulateMedia({reducedMotion: 'no-preference'});
            await active();
            await activate(toggle);
            await active();
            assert(await scene.evaluate((element, original) => element.motionState.renderer === original, renderer),
                'Expansion resumes the same renderer');
            await renderer.dispose();
        };
        for (const viewport of [{width: 320, height: 740}, {width: 390, height: 844},
            {width: 568, height: 320}, {width: 844, height: 390}, {width: 1440, height: 1000}, {width: 3840, height: 2160}]) {
            await page.setViewportSize(viewport);
            await page.waitForTimeout(80);
            assert(await scene.evaluate(element => {
                const canvas = element.querySelector('canvas');
                return canvas.width <= 1920 && canvas.height <= 512 && getComputedStyle(element).pointerEvents === 'none' &&
                    element.getAttribute('aria-hidden') === 'true' && !element.hasAttribute('tabindex');
            }), 'Decoration is bounded, noninteractive and hidden from accessibility');
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            const player = page.locator('#global-player');
            const box = await player.boundingBox();
            console.log(JSON.stringify({check: 'playing dock geometry', viewport, playerHeight: box.height}));
            if (mobileHeights.has(viewport.width)) {
                assert(box.height <= mobileHeights.get(viewport.width),
                    'Compact playing dock at ' + viewport.width + ': ' + box.height + 'px');
            }
            await page.locator('#player-more').click();
            for (const id of ['player-mp3', 'player-source']) {
                const link = page.locator('#' + id);
                assert(await link.locator('svg').isVisible(), 'Compact source icon: ' + id);
                assert(await link.locator('span').isVisible(), 'Open overflow retains source labels: ' + id);
                assert.equal(await link.getAttribute('title'), await link.getAttribute('aria-label'));
            }
            await page.keyboard.press('Escape');
            assert.deepEqual(await player.boundingBox(), box, 'Opening source actions reserves no dock row');
            assert(await audio.evaluate((element, original) => element === original && !element.paused, identity),
                'Resizing preserves the playing engine');
            assert.equal(await audio.getAttribute('src'), source, 'Resizing preserves selected source and queue');
            await page.emulateMedia({reducedMotion: 'reduce'});
            await frozen();
            assert.equal(await scene.locator('canvas').evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
            assert.deepEqual(await player.boundingBox(), box, 'Fallback does not shift player layout');
            await page.emulateMedia({reducedMotion: 'no-preference'});
            await active();
            if (viewport.width === 390) await ribbonGeometry();
            for (const control of ['#player-play', '#player-next', '#player-volume-toggle', '#player-more', '#player-mute', '#player-seek', '#player-volume', '#player-mp3', '#player-source']) {
                await exposePlayerControl(page, control);
                assert(await page.locator(control).evaluate(element => {
                    const box = element.getBoundingClientRect();
                    return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
                }), 'Decoration does not intercept touch/click: ' + control);
                await page.keyboard.press('Tab');
                await exposePlayerControl(page, control, true);
                await page.locator(control).focus();
                assert(await page.locator(control).evaluate(element =>
                    element.matches(':focus-visible') && getComputedStyle(element).outlineStyle !== 'none'),
                'Player keyboard focus remains visible: ' + control);
            }
            await page.keyboard.press('Escape');
            if (viewport.width === 390 || viewport.width === 1440) await compactMotion(viewport);
        }
        await page.setViewportSize({width: 1280, height: 850});
        for (let index = 0; index < 3; index++) {
            await page.locator('#player-play').click();
            await frozen();
            await page.locator('#player-play').click();
            await active();
            await page.locator('#player-next').click();
            await active();
        }
        for (const event of ['waiting', 'seeking']) {
            await audio.evaluate((element, type) => element.dispatchEvent(new Event(type)), event);
            await frozen();
            await audio.evaluate(element => element.dispatchEvent(new Event('playing')));
            await active();
        }
        await page.locator('.song-card').last().locator('.open-player').click();
        await active();
        await audio.evaluate(element => { element.loop = false; element.currentTime = element.duration - .1; });
        await page.locator('#player-status').filter({hasText: 'End of library'}).waitFor();
        await frozen();
        await page.route('https://storage.googleapis.com/**', route => route.abort());
        await page.locator('#play-all').click();
        await page.locator('#player-status').filter({hasText: 'Audio unavailable'}).waitFor();
        await frozen();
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
    const replacement = data.songs.findIndex(song => song.id === 'f65f0acc-6ee1-4070-b582-b0b10f24f531');
    for (const mutate of [
        data => { delete data.songs[replacement].artwork.sourceSongUrl; },
        data => { data.songs[replacement].artwork.sourceSongUrl = catalog.songUrl(data.songs[0].id); },
        data => { data.songs[replacement].artwork.sourceUrl = data.songs[replacement].artwork.sourceUrl.replace('cdn2.suno.ai', 'example.com'); },
        data => { data.songs[replacement].artwork.sourceUrl += '?mutable=1'; },
        data => { data.songs[0].artwork.sourceUrl = data.songs[1].artwork.sourceUrl; },
        data => { data.songs[1].id = data.songs[0].id; },
        data => { data.playback.songs.pop(); },
        data => { data.playback.songs[1].sunoId = data.playback.songs[0].sunoId; },
        data => { data.playback.songs[0].publicUrl = 'https://example.com/audio.mp3'; },
        data => { data.playback.songs[0].sunoUrl = data.playback.songs[1].sunoUrl; },
        data => { data.playback.songs[0].title = 'Incorrect title'; },
        data => { data.playback.songs[0].reference = 'Matthew 16:24-26'; },
        data => { data.delivery.songs.pop(); },
        data => { data.delivery.songs[1].sunoId = data.delivery.songs[0].sunoId; },
        data => { data.delivery.songs[0].title = 'Incorrect title'; },
        data => { data.delivery.songs[0].sha256 = 'stale?v=original'; },
        data => { data.delivery.songs[0].sourceExport.sha256 = data.delivery.songs[0].sha256; },
        data => { data.delivery.songs[0].storageGeneration = data.playback.songs[0].storageGeneration; },
        data => { data.delivery.songs[0].metadata.albumArtist = 'wordmadefire'; },
        data => { data.delivery.songs[0].audio.durationSeconds++; },
        data => { data.delivery.songs[replacement].artwork.deliveryEmbeddedSha256 = data.delivery.songs[replacement].artwork.originalEmbeddedSha256; }
    ]) {
        const invalid = structuredClone(data);
        mutate(invalid);
        assert.throws(() => catalog.validate(invalid));
    }
    assert.throws(() => catalog.audioUrl(data.songs[0].id, 'unreviewed'));
    const changedReceipt = structuredClone(data);
    changedReceipt.delivery.sourceExportReceipt.sha256 = '0'.repeat(64);
    assert.throws(() => require('./build-fire.cjs')(changedReceipt), /Original Suno export receipt changed/);
    const timed = async (name, run) => {
        const start = performance.now();
        await run();
        console.log(JSON.stringify({firePhase: name, seconds: (performance.now() - start) / 1000}));
    };
    await browserTest(root, async ({browser, base}) => {
        if (process.env.FIRE_REAL_MEDIA) {
            await freshStarts(browser, process.env.FIRE_PUBLIC_BASE || base, true);
            return;
        }
        await timed('freshStarts', () => freshStarts(browser, base));
        const visibility = require('./test-fire-visibility.cjs');
        await Promise.all([
            timed('collapsedPlayer', () => collapsedPlayer(browser, base)),
            timed('initialPlayableSelection', () => initialPlayableSelection(browser, base)),
            timed('queueJourney', () => queueJourney(browser, base)),
            timed('journeyMobile', () => journey(browser, base)),
            timed('journeyDesktop', () => journey(browser, base, false))
        ]);
        await timed('visibility', () => visibility(browser, base + '/word-made-fire/'));
        await timed('nativeVisibility', () => visibility.nativeVisibility(browser, base + '/word-made-fire/', audioFixture()));
    }, {
        channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge',
        args: ['--window-size=1280,850', '--enable-automation'],
        ignoreDefaultArgs: ['--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
    });
    const seconds = (performance.now() - start) / 1000;
    console.log(`Word Made Fire journey + smoke: ${seconds.toFixed(2)}s (CI budget: 30s)`);
    if (process.env.CI) assert(seconds <= 30, 'Fire checks must finish within 30 seconds in CI');
};
module.exports.motion = async function testFireMotion() {
    const start = performance.now();
    await browserTest(root, ({browser, base}) => emberlineJourney(browser, base), {
        ignoreDefaultArgs: ['--mute-audio']
    });
    const seconds = (performance.now() - start) / 1000;
    console.log(`Emberline and compact mobile checks: ${seconds.toFixed(2)}s (CI budget: 30s)`);
    if (process.env.CI) assert(seconds <= 30, 'Emberline/mobile checks must finish within 30 seconds in CI');
};
if (require.main === module) module.exports().catch(error => {console.error(error); process.exitCode = 1;});
