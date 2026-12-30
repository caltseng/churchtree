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

async function headerLinks(browser, base) {
  const url = 'https://www.instagram.com/wordmadefire/';
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 375, height: 844 },
    { width: 390, height: 844 },
    { width: 421, height: 844 },
    { width: 461, height: 844 },
  ]) {
    const phone = viewport.width < 600;
    const context = await browser.newContext({
      viewport,
      hasTouch: phone,
      javaScriptEnabled: false,
    });
    try {
      await context.route(url, (route) => route.fulfill({ body: 'Instagram destination' }));
      const page = await context.newPage();
      await page.goto(base + '/word-made-fire/');
      const header = page.getByRole('banner');
      const link = header.getByRole('link', { name: 'Word Made Fire on Instagram', exact: true });
      const suno = header.getByRole('link', { name: 'Word Made Fire playlist on Suno', exact: true });
      const info = header.getByRole('link', { name: 'Info', exact: true });
      assert(await link.locator('svg').isVisible(), 'Instagram glyph should be visible without JavaScript');
      assert(await suno.locator('svg').isVisible(), 'Suno glyph should be visible without JavaScript');
      const { x, y, width, height } = await link.boundingBox();
      assert(width >= 44 && height >= 44, `Instagram hit target is ${width}x${height}`);
      assert.deepEqual(await suno.boundingBox(), { x: x + width, y, width, height }, 'Suno matches Instagram');
      const infoBox = await info.boundingBox();
      assert.equal(infoBox.y, y, 'Info shares the Instagram row without JavaScript');
      const titleBox = await header.getByRole('heading', { level: 1 }).boundingBox();
      assert(infoBox.y < titleBox.y + titleBox.height, 'Header actions do not wrap below the page title');
      assert(infoBox.width >= 44 && infoBox.height >= 44);
      assert.equal(await info.getAttribute('href'), '#about');
      assert.equal(await header.locator('.page-toolbar').count(), 0);
      assert(x >= 0 && y >= 0 && x + width <= viewport.width && y + height <= viewport.height);
      assert(
        await link.evaluate((element) => {
          const { left, width, bottom } = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(left + width / 2, bottom - 1));
        }),
        'The intro must not overlap the bottom of the Instagram hit target',
      );
      assert.equal(await link.getAttribute('href'), url);
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.deepEqual((await link.getAttribute('rel')).split(/\s+/).sort(), ['noopener', 'noreferrer']);

      if (!phone) {
        await header.getByRole('link', { name: 'Main Branch home' }).focus();
        await page.keyboard.press('Tab');
        assert(
          await link.evaluate((element) => {
            const { outlineStyle, outlineWidth } = getComputedStyle(element);
            return element.matches(':focus-visible') && outlineStyle !== 'none' && parseFloat(outlineWidth) > 0;
          }),
          'The Instagram link should show a keyboard focus ring',
        );
        await page.keyboard.press('Tab');
        assert(
          await suno.evaluate((element) => {
            const { outlineStyle, outlineWidth } = getComputedStyle(element);
            return element.matches(':focus-visible') && outlineStyle !== 'none' && parseFloat(outlineWidth) > 0;
          }),
          'The Suno link should follow Instagram and show a keyboard focus ring',
        );
        await page.keyboard.press('Tab');
        assert(await info.evaluate((element) => element.matches(':focus-visible')));
        await link.focus();
      }

      const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        phone ? link.tap() : page.keyboard.press('Enter'),
      ]);
      await popup.waitForURL(url);
      assert.equal(new URL(page.url()).pathname, '/word-made-fire/');
    } finally {
      await context.close();
    }
  }
}

async function sharing(browser, base) {
  const landing = base + '/word-made-fire/';
  const song = data.songs[0];
  const expected = `https://main-branch.com/word-made-fire/?song=${song.id}`;
  await Promise.all(
    [false, true].map(async (phone) => {
      const context = await browser.newContext({
        viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: phone,
        reducedMotion: 'reduce',
      });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript((phone) => {
          Math.random = () => 0.5;
          Object.defineProperty(navigator, 'share', {
            value: phone ? (payload) => Promise.resolve((window.shared = payload)) : undefined,
          });
          Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: (url) => Promise.resolve((window.copied = url)) },
          });
          if (phone) {
            const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
              if (!navigator.userActivation.hasBeenActive)
                return Promise.reject(new DOMException('Autoplay blocked for this test', 'NotAllowedError'));
              return play.call(this);
            };
          }
        }, phone);
        await page.route('https://storage.googleapis.com/**', (route) =>
          route.fulfill({ contentType: 'audio/wav', body: fixture }),
        );
        await page.goto(landing + '?song=retired#listen');
        const audio = page.locator('audio');
        assert.equal(await audio.getAttribute('src'), audioUrl(data.songs[Math.floor(0.5 * data.songs.length)]));
        assert(await audio.evaluate((element) => element.paused && element.currentTime === 0));
        assert.deepEqual(
          await page.locator('.share-song').evaluateAll(
            (buttons, size) =>
              buttons.map((button) => {
                const { top, bottom } = getComputedStyle(button, '::after');
                const hitHeight = button.offsetHeight - (parseFloat(top) || 0) - (parseFloat(bottom) || 0);
                return [
                  button.getAttribute('aria-label'),
                  button.checkVisibility() && button.offsetWidth >= size && hitHeight >= size,
                ];
              }),
            phone ? 44 : 32,
          ),
          data.songs.map(({ title }) => [`Share: ${title}`, true]),
        );
        const share = page
          .locator('.song-card')
          .first()
          .getByRole('button', { name: `Share: ${song.title}`, exact: true });
        let url;
        if (phone) {
          await share.tap();
          const payload = await page.evaluate(() => window.shared);
          assert.deepEqual(payload, { title: song.title, url: expected });
          url = payload.url;
        } else {
          await share.press('Enter');
          await page.getByText('Link copied.', { exact: true }).waitFor({ state: 'visible' });
          url = await page.evaluate(() => window.copied);
          assert.equal(url, expected);
        }
        await page.goto(landing + new URL(url).search);
        assert.equal(await audio.getAttribute('src'), audioUrl(song));
        assert.equal(await page.locator('.open-player[aria-current="true"]').getAttribute('data-song-id'), song.id);
        assert.equal(await page.locator('#player-title').textContent(), song.title);
        if (phone) {
          await page.getByText('Playback blocked. Retry to play.', { exact: true }).waitFor({ state: 'visible' });
          assert(await audio.evaluate((element) => element.paused));
          await page.locator('#player-retry').tap();
        }
        await playing(page);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }),
  );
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
    assert.doesNotMatch(
      await page.locator('body').textContent(),
      /Recording wording and translation (?:have not been independently verified|remain unverified)\./,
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
    const listen = page.locator('#listen');
    const filters = listen.locator('#fire-filters-panel'),
      toggle = listen.getByRole('button', { name: 'Filters', exact: true });
    const query = page.getByRole('searchbox', { name: 'Bible reference' });
    assert(!(await filters.isVisible()));
    await toggle.click();
    const style = page.getByLabel('Style', { exact: true });
    const electroPopIds = ['86a5364c-c589-4a0e-8605-7eb83da0f205', '63e55571-4e77-42ac-ac9c-00b1ab22ca14'];
    assert.equal(await style.getByRole('option', { name: /^electro-pop$/i }).count(), 1);
    await style.selectOption({ label: 'Electro-pop' });
    assert.deepEqual(
      await page
        .locator('.song-card:visible .open-player')
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.songId)),
      electroPopIds,
    );
    assert.deepEqual(await page.locator('.song-card:visible .song-genre').allTextContents(), [
      'Electro-pop',
      'K-pop / electro-pop / theatrical',
    ]);
    await style.selectOption('');
    const book = page.getByRole('radio', { name: reference.book, exact: true });
    await book.locator('..').tap();
    assert(await book.isChecked(), 'Tapping a book tile selects it without dismissing Filters');
    for (const field of [query, style]) {
      assert((await field.boundingBox()).height >= 44, 'Filter fields keep 44px touch targets');
    }
    await query.fill(catalog.referenceLabel(reference));
    const selectedStyleKey = catalog.styleKey(song.styles[0]);
    await style.selectOption(selectedStyleKey);
    const expected = data.songs.filter(
      (entry) =>
        entry.styles.some((label) => catalog.styleKey(label) === selectedStyleKey) &&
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
    const requestSong = data.songs.find((entry) => entry.requestId !== undefined);
    const request = data.requests.find((entry) => entry.id === requestSong.requestId);
    const requestCard = cards.filter({ has: page.locator(`[data-song-id="${requestSong.id}"]`) });
    const requestDetails = requestCard.locator('.song-details');
    await requestDetails.locator('summary').press('Enter');
    const requestNote = requestDetails.getByText(
      `Requested inspiration: ${request.inspiration}. ${request.descriptors}.`,
      {
        exact: true,
      },
    );
    assert(await requestNote.isVisible());
    await page.keyboard.press('Escape');
    assert.equal(
      await cards
        .filter({ has: page.locator(`[data-song-id="${electroPopIds[0]}"]`) })
        .getByText('Requested inspiration:', { exact: false })
        .count(),
      0,
    );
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
    await playing(page);
    await page.evaluate(() => {
      const status = document.querySelector('#player-status');
      const player = document.querySelector('#global-player');
      window.statusLog = [{ text: status.textContent, height: player.offsetHeight }];
      const observer = new MutationObserver(() => {
        window.statusLog.push({
          text: status.textContent,
          quiet: status.classList.contains('sr-only'),
          height: player.offsetHeight,
        });
      });
      observer.observe(status, { childList: true, characterData: true, subtree: true, attributes: true });
    });
    await page.locator('#player-next').click();
    await playing(page);
    const statusLog = await page.evaluate(() => window.statusLog);
    assert(
      statusLog.some((entry) => entry.text === 'Loading audio...'),
      'Loading is announced',
    );
    for (const entry of statusLog.slice(1)) {
      assert(entry.quiet, `Status "${entry.text}" stays visually hidden`);
      assert.equal(entry.height, statusLog[0].height, `Status "${entry.text}" keeps the player height`);
    }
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
      await headerLinks(browser, base);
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
  browserTest(
    root,
    async ({ browser, base }) => {
      await headerLinks(browser, base);
      await visibility(browser, base + '/word-made-fire/', fixture);
    },
    options,
  );
module.exports.sharing = () =>
  browserTest(root, ({ browser, base }) => sharing(browser, base), {
    ...options,
    args: [...options.args, '--autoplay-policy=no-user-gesture-required'],
  });
module.exports.realMedia = () =>
  browserTest(root, ({ browser, base }) => freshStarts(browser, process.env.FIRE_PUBLIC_BASE || base, true), options);
const modes = {
  '--motion': module.exports.motion,
  '--sharing': module.exports.sharing,
  '--real-media': module.exports.realMedia,
};
if (require.main === module) {
  const run = process.argv[2] ? modes[process.argv[2]] : module.exports;
  if (!run) throw new Error('Usage: node app/word-made-fire/test-browser.cjs [--motion|--sharing|--real-media]');
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
