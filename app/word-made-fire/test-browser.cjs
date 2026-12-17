'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const visibility = require('./test-visibility.cjs');
const { checkBudget } = require('../scripts/ci-budget.cjs');
const catalog = require('./catalog.js');
const data = require('./data.cjs');
const audioUrl = require('./test-delivery.cjs');
const root = path.resolve(__dirname, '../..', process.env.CHURCHTREE_TEST_ROOT || 'dist');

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
const playing = (page) =>
  page.waitForFunction(() => {
    const audio = document.querySelector('audio');
    return !audio.paused && audio.currentTime > 0.1;
  });

async function sharing(browser, base) {
  const song = data.songs.at(-2);
  const canonical = `https://main-branch.com/word-made-fire/?song=${song.id}`;
  const route = base + '/word-made-fire/';
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    await page.route('https://storage.googleapis.com/**', (route) =>
      route.fulfill({ contentType: 'audio/wav', body: fixture }),
    );
    await page.addInitScript(() => {
      Math.random = () => 0;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (!navigator.userActivation.isActive)
          return Promise.reject(new DOMException('Autoplay blocked for this test', 'NotAllowedError'));
        return play.call(this);
      };
    });
    await page.goto(route + '?campaign=not-shared');
    const cards = page.locator('.song-card');
    assert.deepEqual(
      await page
        .locator('.share-song:visible')
        .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label'))),
      data.songs.map(({ title }) => `Share: ${title}`),
    );
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (data) => {
          window.shared = data;
        },
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (url) => {
            window.copied = url;
          },
        },
      });
    });
    const card = cards.nth(-2);
    const share = card.getByRole('button', { name: `Share: ${song.title}`, exact: true });
    const hitArea = await share.boundingBox();
    assert(hitArea.width >= 44 && hitArea.height >= 44);
    await share.focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.shared), { title: song.title, url: canonical });
    assert.equal(await page.evaluate(() => window.copied), undefined);
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'share', {
        value: async () => {
          throw new DOMException('No share targets', 'AbortError');
        },
      }),
    );
    await share.tap();
    const copy = card.getByRole('button', { name: `Copy link: ${song.title}`, exact: true });
    await copy.waitFor();
    assert.equal(await page.evaluate(() => window.copied), undefined);
    await copy.press('Enter');
    await card.getByRole('status').getByText('Link copied.', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.copied), canonical);
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await share.tap();
    await card.getByRole('status').getByText('Link copied.', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.copied), canonical);

    await page.goto(base + new URL(canonical).pathname + new URL(canonical).search);
    await page.getByText('Press Play to listen.', { exact: true }).waitFor();
    assert.equal(await page.locator('#player-title').textContent(), song.title);
    assert.equal(await page.locator('audio').getAttribute('src'), audioUrl(song));
    assert.equal(await card.locator('[aria-current="true"]').count(), 1);
    const bounds = await card.boundingBox();
    const playerBounds = await page.locator('#global-player').boundingBox();
    assert(bounds.y >= 0 && bounds.y + bounds.height <= playerBounds.y, 'Linked song is in view above the player');
    await page.locator('#player-play').tap();
    await playing(page);

    for (const invalid of ['not-a-song', '00000000-0000-4000-8000-000000000000']) {
      await page.goto(route + '?song=' + invalid);
      assert.equal(await page.locator('#player-title').textContent(), data.songs[0].title);
      assert(await page.locator('audio').evaluate((element) => element.paused));
      assert.equal(await page.evaluate(() => scrollY), 0);
    }
  } finally {
    await context.close();
  }
}

async function freshStarts(browser, base, realMedia = false) {
  const cases = [
    ['mouse', '#player-play'],
    ['keyboard', '#player-play'],
    ['touch', '#player-play'],
    ['keyboard', '.open-player'],
    ['mouse', '#play-all'],
    ['touch', '#shuffle'],
  ];
  const run = async ([gesture, selector]) => {
    const context = await browser.newContext({ hasTouch: gesture === 'touch', reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      await page.addInitScript(() => {
        Math.random = () => 0.5;
      });
      if (!realMedia)
        await page.route('https://storage.googleapis.com/**', (route) =>
          route.fulfill({ contentType: 'audio/wav', body: fixture }),
        );
      await page.goto(base + '/word-made-fire/');
      const audio = page.locator('audio');
      const source = audioUrl(data.songs[Math.floor(0.5 * data.songs.length)]);
      assert.equal(await audio.getAttribute('src'), source);
      assert(await audio.evaluate((element) => element.paused && element.currentTime === 0 && !element.muted));
      const button = page.locator(selector).first();
      if (gesture === 'keyboard') {
        await button.focus();
        await page.keyboard.press('Enter');
      } else if (gesture === 'touch') await button.tap();
      else await button.locator('svg').click();
      await playing(page);
      const before = await audio.evaluate((element) => element.currentTime);
      await page.waitForFunction((time) => document.querySelector('audio').currentTime > time + 0.1, before);
      assert.equal(await page.locator('#player-play').getAttribute('aria-label'), 'Pause');
      if (selector === '#player-play') assert.equal(await audio.getAttribute('src'), source);
      if (realMedia) {
        const initial = await audio.getAttribute('src');
        await page.locator('#player-next').click();
        await page.waitForFunction((previous) => {
          const audio = document.querySelector('audio');
          return audio.getAttribute('src') !== previous && !audio.paused && audio.currentTime > 0.1;
        }, initial);
      }
    } finally {
      await context.close();
    }
  };
  if (realMedia) {
    for (const entry of cases) await run(entry);
  } else await Promise.all(cases.map(run));
}

async function journey(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    const errors = [],
      mediaRequests = [],
      homeImages = [];
    let mediaFails = false;
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.request().resourceType() === 'image' && new URL(page.url()).pathname === '/')
        homeImages.push(response);
    });
    await page.addInitScript(() => {
      Math.random = () => 0.25;
    });
    await page.route('https://suno.com/**', () => assert.fail('Playback must not request the provider'));
    await page.route('https://storage.googleapis.com/**', (route) => {
      mediaRequests.push(route.request().url());
      if (mediaFails) return route.abort();
      const range = route
        .request()
        .headers()
        .range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = range ? Number(range[1]) : 0;
      const end = range && range[2] ? Math.min(Number(range[2]), fixture.length - 1) : fixture.length - 1;
      return route.fulfill({
        status: range ? 206 : 200,
        contentType: 'audio/wav',
        headers: {
          'accept-ranges': 'bytes',
          ...(range ? { 'content-range': `bytes ${start}-${end}/${fixture.length}` } : {}),
        },
        body: fixture.subarray(start, end + 1),
      });
    });
    await page.goto(base + '/');
    await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
    const homeBytes = await Promise.all(homeImages.map(async (response) => (await response.body()).length));
    assert(homeBytes.reduce((sum, size) => sum + size, 0) <= 150000, 'Home images stay within 150 KB');
    await page.locator('.toy[data-id="word-made-fire"] .toy-trigger').focus();
    await page.locator('.toy[data-id="word-made-fire"] .toy-action').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + '/word-made-fire/');
    const cards = page.locator('.song-card'),
      buttons = page.locator('.open-player');
    const tagline = page.locator('.fire-tagline');
    assert.equal(
      (await tagline.textContent()).replace(/\s+/g, ' ').trim(),
      'Were not our hearts burning within us while he talked with us on the road and opened the Scriptures to us?— Luke 24:32',
    );
    assert.equal(await page.locator('#playback-gap').count(), 0);
    assert.equal(await page.locator('.niv-note').count(), 0);
    assert.equal(await page.locator('[aria-describedby~="playback-gap"]').count(), 0);
    assert.match(
      await page.locator('#listen > details').textContent(),
      /Recording wording and translation remain unverified\./,
    );
    assert.equal(await page.locator('#player-status').getAttribute('role'), 'status');
    assert.equal(await page.locator('#player-status').getAttribute('aria-live'), 'polite');
    const sources = data.songs.map(audioUrl);
    assert.deepEqual(
      await buttons.evaluateAll((nodes) => nodes.map((node) => node.dataset.title)),
      data.songs.map((song) => song.title),
    );
    await audioUrl.checkPage(page);
    assert.deepEqual(await buttons.evaluateAll((nodes) => nodes.map((node) => node.dataset.audioUrl)), sources);
    const audio = page.locator('audio'),
      play = page.locator('#player-play');
    const identity = await audio.elementHandle();
    assert.equal(await page.locator('audio').count(), 1);
    assert.equal(await page.locator('iframe, video, .song-card audio').count(), 0);
    assert.equal(await audio.getAttribute('preload'), 'none');
    assert.equal(await audio.getAttribute('autoplay'), null);
    assert.equal(mediaRequests.length, 0, 'Preselection does not fetch media');

    const selected = data.songs.findIndex((song) => song.references.length && song.styles.length);
    const song = data.songs[selected],
      reference = song.references[0];
    const filters = page.locator('#fire-filters-panel'),
      toggle = page.getByRole('button', { name: 'Filters', exact: true });
    const query = page.getByRole('searchbox', { name: 'Bible reference' });
    assert(!(await filters.isVisible()));
    await toggle.click();
    await page.getByRole('radio', { name: reference.book, exact: true }).locator('..').tap();
    await query.fill(catalog.referenceLabel(reference));
    await page.getByLabel('Style', { exact: true }).selectOption(song.styles[0]);
    const expected = data.songs.filter(
      (entry) =>
        entry.styles.includes(song.styles[0]) &&
        entry.references.some(
          (ref) =>
            ref.book === reference.book &&
            ref.chapter === reference.chapter &&
            (reference.start === null ||
              (ref.start !== null && ref.start <= reference.end && ref.end >= reference.start)),
        ),
    );
    assert.deepEqual(
      await page
        .locator('.song-card:visible .open-player')
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.title)),
      expected.map((entry) => entry.title),
    );
    await query.press('Escape');
    assert(!(await filters.isVisible()));
    assert(await toggle.evaluate((element) => element === document.activeElement));
    await toggle.click();
    assert.equal(await query.inputValue(), catalog.referenceLabel(reference));
    await query.fill('no-matching-book');
    assert.equal(await page.locator('.song-card:visible').count(), 0);
    assert(await page.locator('#no-songs').isVisible());
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
    await toggle.click();
    const details = cards.nth(selected).locator('.song-details');
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert(await details.evaluate((element) => element.open));
    await page.keyboard.press('Escape');
    assert(!(await details.evaluate((element) => element.open)));
    await cards.nth(selected).locator('.song-cover').tap();
    assert(await details.evaluate((element) => element.open));
    await cards.nth(selected).locator('.song-cover').tap();

    await buttons.nth(selected).click();
    await playing(page);
    assert.equal(await audio.getAttribute('src'), sources[selected]);
    assert.equal(await page.locator('#player-title').textContent(), song.title);
    await play.focus();
    await page.keyboard.press('Space');
    assert(await audio.evaluate((element) => element.paused));
    const position = await audio.evaluate((element) => element.currentTime);
    await page.locator('#player-seek').press('ArrowRight');
    console.log('Seek control', await page.locator('#player-seek').evaluate((element) => element.outerHTML));
    console.log(
      'Seek media',
      await audio.evaluate((element) => [element.currentTime, element.duration, element.paused]),
    );
    console.log('Seek focus', await page.evaluate(() => document.activeElement.id));
    await page.waitForFunction((time) => document.querySelector('audio').currentTime !== time, position);
    assert(await audio.evaluate((element) => element.paused));
    await page.locator('#player-volume-toggle').click();
    const volume = page.getByRole('slider', { name: 'Volume', exact: true });
    await volume.press('Home');
    assert.equal(await audio.evaluate((element) => element.volume), 0);
    await page.getByRole('button', { name: 'Unmute', exact: true }).click();
    await volume.press('Escape');
    assert(!(await volume.isVisible()));
    await page.locator('#player-more').click();
    assert.equal(await page.locator('#player-mp3').getAttribute('href'), sources[selected]);
    assert.equal(await page.locator('#player-source').getAttribute('href'), catalog.songUrl(song.id));
    await page.keyboard.press('Escape');
    assert(await page.locator('#player-more').evaluate((element) => element === document.activeElement));
    await play.click();
    await playing(page);
    await audio.evaluate((element) => {
      element.loop = true;
    });
    await toggle.click();
    await query.fill('no-matching-book');
    assert(await audio.evaluate((element, original) => element === original && !element.paused, identity));
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await toggle.click();
    for (const viewport of [
      { width: 320, height: 740 },
      { width: 844, height: 390 },
      { width: 1280, height: 850 },
    ]) {
      await page.setViewportSize(viewport);
      await page.locator('#player-size').click();
      assert.equal(await page.locator('#player-size').getAttribute('aria-expanded'), 'false');
      assert((await page.locator('#global-player').boundingBox()).height <= 60);
      assert.equal(await page.locator('#global-player button:visible').count(), 2);
      assert(await audio.evaluate((element, original) => element === original && !element.paused, identity));
      await page.locator('#player-size').click();
      await page.locator('.fire-footer a').scrollIntoViewIfNeeded();
      assert(await page.getByRole('banner').evaluate((header) => header.getBoundingClientRect().bottom <= 0));
      await page.waitForFunction(
        () =>
          document.querySelector('.fire-footer a').getBoundingClientRect().bottom <=
          document.querySelector('#global-player').getBoundingClientRect().top,
      );
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await audio.evaluate((element) => {
      element.loop = false;
    });
    await page.locator('#play-all').click();
    await playing(page);
    assert.equal(await audio.getAttribute('src'), sources[0]);
    await audio.evaluate((element) => {
      element.currentTime = element.duration - 0.05;
    });
    await page.waitForFunction((source) => document.querySelector('audio').getAttribute('src') === source, sources[1]);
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
    await audio.evaluate((element) => {
      element.currentTime = element.duration - 0.05;
    });
    await page.waitForFunction((source) => document.querySelector('audio').getAttribute('src') === source, shuffled[0]);
    await playing(page);
    assert.equal(await page.locator('#player-queue').textContent(), `1/${sources.length}`);
    assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /shuffled library/);
    assert(await audio.evaluate((element, original) => element === original, identity));
    await page.locator('#player-next').click();
    assert.equal(await audio.getAttribute('src'), shuffled[1]);
    await page.locator('#player-previous').click();
    assert.equal(await audio.getAttribute('src'), shuffled[0]);
    assert(await page.locator('#player-previous').isDisabled());
    await page.locator('#play-all').click();
    assert.match(await page.locator('#player-queue').getAttribute('aria-label'), /ordered library/);
    await page.locator(`[data-audio-url="${sources.at(-1)}"]`).click();
    await playing(page);
    assert.equal(await page.locator('#player-queue').textContent(), `${sources.length}/${sources.length}`);
    await audio.evaluate((element) => {
      element.currentTime = element.duration - 0.05;
    });
    await page.waitForFunction((source) => document.querySelector('audio').getAttribute('src') === source, sources[0]);
    await playing(page);
    assert.equal(await page.locator('#player-queue').textContent(), `1/${sources.length}`);
    await page.locator('#play-all').click();
    await playing(page);
    mediaFails = true;
    await page.locator('#player-size').click();
    await audio.evaluate((element) => {
      element.currentTime = element.duration - 0.05;
    });
    await page.locator('#player-status').filter({ hasText: 'Audio unavailable' }).waitFor();
    assert.equal(await page.locator('#player-size').getAttribute('aria-expanded'), 'true');
    assert(await page.locator('#player-retry').isVisible());
    mediaFails = false;
    await page.locator('#player-retry').click();
    await playing(page);
    assert(!(await page.locator('#player-retry').isVisible()));
    assert(await audio.evaluate((element, original) => element === original, identity));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const options = {
  channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge',
  args: ['--window-size=1280,850'],
  ignoreDefaultArgs: [
    '--mute-audio',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
  ],
};
module.exports = async function testFire() {
  const start = performance.now();
  catalog.validate(data);
  await browserTest(
    root,
    async ({ browser, base }) => {
      await sharing(browser, base);
      await freshStarts(browser, base);
      await journey(browser, base);
      await visibility(browser, base + '/word-made-fire/', fixture);
      await require('./test-videos.cjs')(browser, base);
    },
    options,
  );
  const seconds = (performance.now() - start) / 1000;
  checkBudget('fire', seconds);
};
module.exports.motion = () =>
  browserTest(root, ({ browser, base }) => visibility(browser, base + '/word-made-fire/', fixture), options);
module.exports.realMedia = () =>
  browserTest(root, ({ browser, base }) => freshStarts(browser, process.env.FIRE_PUBLIC_BASE || base, true), options);
const modes = {
  '--motion': module.exports.motion,
  '--real-media': module.exports.realMedia,
  '--sharing': () => browserTest(root, ({ browser, base }) => sharing(browser, base), options),
};
if (require.main === module) {
  const run = process.argv[2] ? modes[process.argv[2]] : module.exports;
  if (!run) throw new Error('Usage: node app/word-made-fire/test-browser.cjs [--motion|--real-media|--sharing]');
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
