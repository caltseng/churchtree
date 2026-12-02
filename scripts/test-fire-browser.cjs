'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const visibility = require('./test-fire-visibility.cjs');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');
const repo = path.resolve(__dirname, '..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');

function audioFixture() {
  const dataBytes = 16000 * 2 * 4;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}
const fixture = audioFixture();
const playing = page => page.waitForFunction(() => {
    const audio = document.querySelector('audio');
    return !audio.paused && audio.currentTime > .1;
});

async function freshStarts(browser, base, realMedia = false) {
    const cases = [['mouse', '#player-play'], ['keyboard', '#player-play'], ['touch', '#player-play'],
        ['keyboard', '.open-player'], ['mouse', '#play-all'], ['touch', '#shuffle']];
    const run = async ([gesture, selector]) => {
        const context = await browser.newContext({hasTouch: gesture === 'touch', reducedMotion: 'reduce'});
        try {
            const page = await context.newPage();
            await page.addInitScript(() => { Math.random = () => .5; });
            if (!realMedia) await page.route('https://storage.googleapis.com/**', route =>
                route.fulfill({contentType: 'audio/wav', body: fixture}));
            await page.goto(base + '/word-made-fire/');
            const sources = await page.locator('[data-audio-url]').evaluateAll(nodes => nodes.map(node => node.dataset.audioUrl));
            const audio = page.locator('audio');
            const source = sources[Math.floor(.5 * sources.length)];
            assert.equal(await audio.getAttribute('src'), source);
            assert(await audio.evaluate(element => element.paused && element.currentTime === 0 && !element.muted));
            const button = page.locator(selector).first();
            if (gesture === 'keyboard') {
                await button.focus();
                await page.keyboard.press('Enter');
            } else if (gesture === 'touch') await button.tap();
            else await button.locator('svg').click();
            await playing(page);
            const before = await audio.evaluate(element => element.currentTime);
            await page.waitForFunction(time => document.querySelector('audio').currentTime > time + .1, before);
            assert.equal(await page.locator('#player-play').getAttribute('aria-label'), 'Pause');
            assert.equal(await page.locator('audio').count(), 1);
            assert(await audio.evaluate(element => !element.muted && element.volume === 1));
            if (selector === '#player-play') assert.equal(await audio.getAttribute('src'), source);
            if (realMedia) {
                const initial = await audio.getAttribute('src');
                await page.locator('#player-next').click();
                await page.waitForFunction(previous => {
                    const audio = document.querySelector('audio');
                    return audio.getAttribute('src') !== previous && !audio.paused && audio.currentTime > .1;
                }, initial);
            }
        } finally { await context.close(); }
    };
    if (realMedia) {
        for (const entry of cases) await run(entry);
    } else await Promise.all(cases.map(run));
}

async function journey(browser, base) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, reducedMotion: 'reduce'});
    try {
        const page = await context.newPage(), errors = [], mediaRequests = [];
        let mediaFails = false;
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => { Math.random = () => .25; });
        await page.route('https://suno.com/**', () => assert.fail('Playback must not request the provider'));
        await page.route('https://storage.googleapis.com/**', route => {
            mediaRequests.push(route.request().url());
            if (mediaFails) return route.abort();
            const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
            const start = range ? Number(range[1]) : 0;
            const end = range && range[2] ? Math.min(Number(range[2]), fixture.length - 1) : fixture.length - 1;
            return route.fulfill({status: range ? 206 : 200, contentType: 'audio/wav',
                headers: {'accept-ranges': 'bytes', ...(range ? {'content-range': `bytes ${start}-${end}/${fixture.length}`} : {})},
                body: fixture.subarray(start, end + 1)});
        });
        await page.goto(base + '/');
        await page.locator('.tool-card[data-id="word-made-fire"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(base + '/word-made-fire/');
        const cards = page.locator('.song-card'), buttons = page.locator('.open-player');
        assert.deepEqual(await buttons.evaluateAll(nodes => nodes.map(node => node.dataset.title)), data.songs.map(song => song.title));
        const sources = data.songs.map(song => catalog.audioUrl(song.id));
        assert.deepEqual(await buttons.evaluateAll(nodes => nodes.map(node => node.dataset.audioUrl)), sources);
        const audio = page.locator('audio'), play = page.locator('#player-play');
        const identity = await audio.elementHandle();
        assert.equal(await page.locator('audio').count(), 1);
        assert.equal(await page.locator('iframe, video, .song-card audio').count(), 0);
        assert.equal(await audio.getAttribute('preload'), 'none');
        assert.equal(await audio.getAttribute('autoplay'), null);
        assert.equal(mediaRequests.length, 0, 'Preselection does not fetch media');

        const selected = data.songs.findIndex(song => song.references.length && song.styles.length);
        const song = data.songs[selected], reference = song.references[0];
        const filters = page.locator('#fire-filters-panel'), toggle = page.getByRole('button', {name: 'Filters', exact: true});
        const query = page.getByRole('searchbox', {name: 'Bible reference'});
        assert(!await filters.isVisible());
        await toggle.click();
        await page.getByRole('radio', {name: reference.book, exact: true}).locator('..').tap();
        await query.fill(catalog.referenceLabel(reference));
        await page.getByLabel('Style', {exact: true}).selectOption(song.styles[0]);
        const expected = data.songs.filter(entry => entry.styles.includes(song.styles[0]) &&
            entry.references.some(ref => ref.book === reference.book && ref.chapter === reference.chapter &&
                (reference.start === null || (ref.start !== null && ref.start <= reference.end && ref.end >= reference.start))));
        assert.deepEqual(await page.locator('.song-card:visible .open-player').evaluateAll(nodes => nodes.map(node => node.dataset.title)),
            expected.map(entry => entry.title));
        await query.press('Escape');
        assert(!await filters.isVisible());
        assert(await toggle.evaluate(element => element === document.activeElement));
        await toggle.click();
        assert.equal(await query.inputValue(), catalog.referenceLabel(reference));
        await query.fill('no-matching-book');
        assert.equal(await page.locator('.song-card:visible').count(), 0);
        assert(await page.locator('#no-songs').isVisible());
        await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
        assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
        await toggle.click();
        const details = cards.nth(selected).locator('.song-details');
        await details.locator('summary').focus();
        await page.keyboard.press('Enter');
        assert(await details.evaluate(element => element.open));
        await page.keyboard.press('Escape');
        assert(!await details.evaluate(element => element.open));
        await cards.nth(selected).locator('.song-cover').tap();
        assert(await details.evaluate(element => element.open));
        await cards.nth(selected).locator('.song-cover').tap();

        await buttons.nth(selected).click();
        await playing(page);
        assert.equal(await audio.getAttribute('src'), sources[selected]);
        assert.equal(await page.locator('#player-title').textContent(), song.title);
        assert.equal(await page.locator('#player-reference').textContent(), song.references.map(catalog.referenceLabel).join('; '));
        await play.focus();
        await page.keyboard.press('Space');
        assert(await audio.evaluate(element => element.paused));
        assert.equal(await buttons.nth(selected).getAttribute('aria-label'), 'Play: ' + song.title);
        await page.locator('#player-seek').focus();
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => Math.abs(document.querySelector('audio').currentTime - .1) < .05);
        await page.locator('#player-volume-toggle').click();
        const volume = page.getByRole('slider', {name: 'Volume', exact: true});
        await volume.press('Home');
        assert.equal(await audio.evaluate(element => element.volume), 0);
        await page.getByRole('button', {name: 'Unmute', exact: true}).click();
        await volume.press('Escape');
        assert(!await volume.isVisible());
        await page.locator('#player-more').click();
        assert.equal(await page.locator('#player-mp3').getAttribute('href'), sources[selected]);
        assert.equal(await page.locator('#player-source').getAttribute('href'), catalog.songUrl(song.id));
        await page.keyboard.press('Escape');
        assert(await page.locator('#player-more').evaluate(element => element === document.activeElement));
        await play.click();
        await playing(page);
        await audio.evaluate(element => { element.loop = true; });
        await toggle.click();
        await query.fill('no-matching-book');
        assert(await audio.evaluate((element, original) => element === original && !element.paused, identity));
        assert(await page.locator('#global-player').isVisible());
        await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
        await toggle.click();

        for (const viewport of [{width: 320, height: 740}, {width: 844, height: 390}, {width: 1280, height: 850}]) {
            await page.setViewportSize(viewport);
            await page.locator('#player-size').click();
            assert.equal(await page.locator('#player-size').getAttribute('aria-expanded'), 'false');
            assert((await page.locator('#global-player').boundingBox()).height <= 60);
            assert.equal(await page.locator('#global-player button:visible').count(), 2);
            assert(await audio.evaluate((element, original) => element === original && !element.paused, identity));
            assert.equal(await audio.getAttribute('src'), sources[selected]);
            await page.locator('#player-size').click();
            await page.locator('.fire-footer a').scrollIntoViewIfNeeded();
            await page.waitForFunction(() => document.querySelector('.fire-footer a').getBoundingClientRect().bottom <=
                document.querySelector('#global-player').getBoundingClientRect().top);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            for (const selector of ['#player-play', '#player-size', '#play-all', '#shuffle']) {
                const control = page.locator(selector);
                await control.focus();
                await page.keyboard.press('Tab');
                await page.keyboard.press('Shift+Tab');
                assert(await control.evaluate(element => {
                    const box = element.getBoundingClientRect();
                    return box.width >= 44 && box.height >= 44 && element.matches(':focus-visible');
                }), 'Controls remain touch/keyboard accessible: ' + selector);
            }
        }
        await audio.evaluate(element => { element.loop = false; });
        await page.locator('#play-all').click();
        await playing(page);
        assert.equal(await audio.getAttribute('src'), sources[0]);
        await audio.evaluate(element => { element.currentTime = element.duration - .05; });
        await page.waitForFunction(source => document.querySelector('audio').getAttribute('src') === source, sources[1]);
        await page.locator('#player-previous').click();
        assert.equal(await audio.getAttribute('src'), sources[0]);
        await page.locator('#shuffle').click();
        const shuffled = [];
        for (let index = 0; index < sources.length; index++) {
            shuffled.push(await audio.getAttribute('src'));
            assert.equal(await page.locator('#player-queue').textContent(), `${index + 1}/${sources.length}`);
            assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /shuffled library/);
            if (index < sources.length - 1) await page.locator('#player-next').click();
        }
        assert.deepEqual([...shuffled].sort(), [...sources].sort());
        assert.notDeepEqual(shuffled, sources);
        assert(await page.locator('#player-next').isDisabled());
        await playing(page);
        await audio.evaluate(element => { element.currentTime = element.duration - .05; });
        await page.locator('#player-status').filter({hasText: 'End of library'}).waitFor();
        await page.locator('#player-previous').click();
        assert.equal(await audio.getAttribute('src'), shuffled.at(-2));
        await buttons.first().click();
        assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /ordered library/);
        await playing(page);
        mediaFails = true;
        await page.locator('#player-size').click();
        await audio.evaluate(element => { element.currentTime = element.duration - .05; });
        await page.locator('#player-status').filter({hasText: 'Audio unavailable'}).waitFor();
        assert.equal(await page.locator('#player-size').getAttribute('aria-expanded'), 'true');
        assert(await page.locator('#player-retry').isVisible());
        mediaFails = false;
        await page.locator('#player-retry').click();
        await playing(page);
        assert(!await page.locator('#player-retry').isVisible());
        assert(await audio.evaluate((element, original) => element === original, identity));
        assert.deepEqual(errors, []);
    } finally { await context.close(); }
}

const options = {args: ['--window-size=1280,850'],
    ignoreDefaultArgs: ['--mute-audio', '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']};
module.exports = async function testFire() {
  const start = performance.now();
  const data = require('../word-made-fire/data.cjs');
  catalog.validate(data);
  assert.equal(data.songs.length, 14);
  const titles = new Map(data.songs.map((song) => [song.id, song.title]));
  for (const [id, title] of [
    ['9eb6a528-01e5-47fd-bae3-7a885e8c7c98', 'Pure & Faultless'],
    ['5e70d401-e4cc-4da5-9f53-d5d358fcf6d8', 'Nothing Lacking'],
    ['bffc0b2c-ddb7-4d76-8cac-952f179fa356', 'Seek the Peace'],
    ['f814a483-a16c-4887-a2a4-94ab11e40ed2', "Tomorrow's Wonders"],
    ['f65f0acc-6ee1-4070-b582-b0b10f24f531', 'Take Up Your Cross'],
  ])
    assert.equal(titles.get(id), title);
  const replacement = data.songs.findIndex((song) => song.id === 'f65f0acc-6ee1-4070-b582-b0b10f24f531');
  for (const mutate of [
    (data) => {
      delete data.songs[replacement].artwork.sourceSongUrl;
    },
    (data) => {
      data.songs[replacement].artwork.sourceSongUrl = catalog.songUrl(data.songs[0].id);
    },
    (data) => {
      data.songs[replacement].artwork.sourceUrl = data.songs[replacement].artwork.sourceUrl.replace(
        'cdn2.suno.ai',
        'example.com',
      );
    },
    (data) => {
      data.songs[replacement].artwork.sourceUrl += '?mutable=1';
    },
    (data) => {
      data.songs[0].artwork.sourceUrl = data.songs[1].artwork.sourceUrl;
    },
    (data) => {
      data.songs[1].id = data.songs[0].id;
    },
    (data) => {
      data.playback.songs.pop();
    },
    (data) => {
      data.playback.songs[1].sunoId = data.playback.songs[0].sunoId;
    },
    (data) => {
      data.playback.songs[0].publicUrl = 'https://example.com/audio.mp3';
    },
    (data) => {
      data.playback.songs[0].sunoUrl = data.playback.songs[1].sunoUrl;
    },
    (data) => {
      data.playback.songs[0].title = 'Incorrect title';
    },
    (data) => {
      data.playback.songs[0].reference = 'Matthew 16:24-26';
    },
  ]) {
    const invalid = structuredClone(data);
    mutate(invalid);
    assert.throws(() => catalog.validate(invalid));
  }
  const timed = async (name, run) => {
    const start = performance.now();
    catalog.validate(data);
    await browserTest(root, async ({browser, base}) => {
        await Promise.all([freshStarts(browser, base), journey(browser, base)]);
        await visibility(browser, base + '/word-made-fire/', fixture, data.songs.length);
    }, options);
    const seconds = (performance.now() - start) / 1000;
    console.log(`Word Made Fire app behavior: ${seconds.toFixed(2)}s (CI budget: 30s)`);
    if (process.env.CI) assert(seconds <= 30, 'Fire checks must finish within 30 seconds in CI');
};
module.exports.motion = () => browserTest(root, ({browser, base}) =>
    visibility(browser, base + '/word-made-fire/', fixture, data.songs.length), options);
module.exports.realMedia = () => browserTest(root, ({browser, base}) =>
    freshStarts(browser, process.env.FIRE_PUBLIC_BASE || base, true), options);
if (require.main === module) module.exports().catch(error => {console.error(error); process.exitCode = 1;});
