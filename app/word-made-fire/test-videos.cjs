const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validate, control } = require('./videos.cjs');
const data = require('./data.cjs');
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

function metadataTests() {
  const songId = data.songs[0].id;
  const prefix = 'https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/' + songId + '/';
  const video = {
    songId,
    kind: 'preview',
    src: prefix + 'preview.mp4?v=' + 'a'.repeat(64),
    poster: prefix + 'preview.jpg?v=' + 'b'.repeat(64),
    durationSeconds: 15,
    width: 1080,
    height: 1920,
    reviewNotes: 'Internal production evidence must never reach generated HTML.',
    credit: 'Synthetic local playback fixture.',
    description: 'A quiet lakeside campfire.',
    sourceAudioStartSeconds: 0,
    sourceUrl: 'https://example.com/footage',
    licenseUrl: 'https://example.com/license',
  };
  assert.deepEqual(validate([video], data.songs), [video]);
  assert.deepEqual(validate([{ ...video, kind: 'full', durationSeconds: 185 }], data.songs).length, 1);
  assert.throws(
    () => validate([{ ...video, kind: 'full', sourceAudioStartSeconds: 1 }], data.songs),
    /Invalid video metadata/,
  );
  assert.equal(control(data.songs[0], null), '');
  assert.match(control({ title: '<script>"' }, video), /&lt;script&gt;&quot;/);
  assert(!control(data.songs[0], video).includes(video.reviewNotes));
  assert.match(control(data.songs[0], video), /data-video-kind="preview"/);
  assert.match(control(data.songs[0], video), /data-video-description="A quiet lakeside campfire\."/);
  assert(!control(data.songs[0], video).includes('data-video-offset'));
  assert.match(control(data.songs[0], { ...video, kind: 'full' }), /data-video-kind="full"/);
  for (const change of [
    { songId: 'unknown' },
    { kind: 'clip' },
    { durationSeconds: 0 },
    { durationSeconds: NaN },
    { width: 0 },
    { height: 1.5 },
    { description: '' },
    { description: 12 },
    { credit: '' },
    { sourceAudioStartSeconds: -1 },
    { sourceAudioStartSeconds: NaN },
    { sourceUrl: 'javascript:alert(1)' },
    { sourceUrl: 'https://user:password@example.com/' },
    { licenseUrl: 'http://example.com/' },
    { src: 'javascript:alert(1)' },
    { src: prefix + '../preview.mp4?v=' + 'a'.repeat(64) },
    { src: prefix + 'preview.mp4' },
    { poster: prefix + 'poster.svg?v=' + 'a'.repeat(64) },
    { poster: video.poster + '&extra=1' },
    { poster: video.poster.replace('storage.googleapis.com', 'example.com') },
  ])
    assert.throws(() => validate([{ ...video, ...change }], data.songs), /Invalid video/);
  assert.throws(() => validate([video, video], data.songs), /Invalid video/);
  assert.throws(() => validate({}, data.songs), /Expected a video list/);
  const videos = validate(require('./videos.json'), data.songs);
  for (const video of videos) {
    assert(video.description?.trim(), 'Every published video has listener-friendly context');
  }
}

function fixturePage() {
  let index = 0;
  return fs
    .readFileSync(path.join(root, 'word-made-fire', 'index.html'), 'utf8')
    .replace(/<button\b[^>]*\bclass="watch-video"[^>]*>[\s\S]*?<\/button>/g, '')
    .replace(
      '<p class="fire-eyebrow">Listen</p>',
      '<p class="fire-eyebrow">Local fixture demo - not approved media</p>',
    )
    .replaceAll('<div class="song-controls">', (match) => {
      const song = data.songs[index++];
      if (index > 2) return match;
      return (
        match +
        control(song, {
          kind: index === 1 ? 'preview' : 'full',
          src: './__fixture/video.webm',
          poster: './__fixture/poster.svg',
          durationSeconds: 2,
          width: 270,
          height: 480,
          credit: 'Synthetic local playback fixture.',
          reviewNotes: 'Not a production video.',
          description: index === 1 ? 'A quiet lakeside campfire.' : 'The full lyric video.',
          sourceAudioStartSeconds: 0,
          sourceUrl: index === 1 ? 'https://example.com/footage' : undefined,
          licenseUrl: index === 1 ? 'https://example.com/license' : undefined,
        })
      );
    });
}

const poster = `<svg xmlns="http://www.w3.org/2000/svg" width="270" height="480" viewBox="0 0 270 480"><rect width="270" height="480" fill="#171717"/><text x="135" y="215" fill="#ff8a3d" text-anchor="middle" font-family="sans-serif" font-size="18">Local playback fixture</text><text x="135" y="250" fill="white" text-anchor="middle" font-family="sans-serif" font-size="13">Not a production video</text></svg>`;

async function mediaFixture(browser) {
  const page = await browser.newPage();
  try {
    const bytes = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 270;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      const stream = canvas.captureStream(12);
      const audio = new AudioContext();
      await audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      gain.gain.value = 0;
      const destination = audio.createMediaStreamDestination();
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
      const chunks = [];
      const done = new Promise((resolve) => {
        recorder.addEventListener('dataavailable', (event) => chunks.push(event.data));
        recorder.addEventListener('stop', resolve, { once: true });
      });
      let frame = 0;
      const paint = setInterval(() => {
        ctx.fillStyle = '#171717';
        ctx.fillRect(0, 0, 270, 480);
        ctx.fillStyle = '#ff8a3d';
        ctx.fillRect(24, 300, (frame++ % 24) * 9, 4);
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Local playback fixture', 135, 215);
        ctx.font = '13px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Not a production video', 135, 250);
      }, 80);
      recorder.start();
      await new Promise((resolve) => setTimeout(resolve, 2100));
      recorder.stop();
      await done;
      clearInterval(paint);
      stream.getTracks().forEach((track) => track.stop());
      await audio.close();
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    });
    return Buffer.from(bytes);
  } finally {
    await page.close();
  }
}

async function assertSongTileLayout(page, viewport) {
  await page.locator('.song-card .open-player:visible').first().waitFor();
  const tiles = await page.locator('.song-card:visible').evaluateAll((cards) =>
    cards.map((card) => {
      const { top, bottom, left, right, height } = card.getBoundingClientRect();
      const genre = card.querySelector('.song-genre');
      const controls = [...card.querySelectorAll('.song-controls button:not([hidden])')];
      return {
        title: card.querySelector('h3').textContent.trim(),
        top,
        height,
        fits:
          card.scrollWidth <= card.clientWidth &&
          genre.scrollWidth <= genre.clientWidth &&
          controls.every((button) => {
            const rect = button.getBoundingClientRect();
            return rect.left >= left && rect.right <= right && rect.bottom <= bottom && rect.width > 0;
          }),
        genreAboveControls: controls.every(
          (button) => button.getBoundingClientRect().top >= genre.getBoundingClientRect().bottom,
        ),
        controlRows: new Set(controls.map((button) => Math.round(button.getBoundingClientRect().top))).size,
      };
    }),
  );
  assert(new Set(tiles.map(({ top }) => top)).size > 1, 'Expected multiple rows of songs');
  for (const tile of tiles) {
    const label = `${viewport.width}px: ${tile.title}`;
    assert(Math.abs(tile.height - tiles[0].height) < 1, `${label} should match the first tile's height`);
    assert(tile.fits, `${label} clips its text or controls`);
    assert(tile.genreAboveControls, `${label} should give the genre its own row`);
    if (viewport.width >= 360 && viewport.width <= 600) {
      assert.equal(tile.controlRows, 1, `${label} should keep its phone controls on one row`);
    }
  }
}

async function layoutTests(browser, base) {
  // One minute of synthetic solid-color 90x160 VP9, encoded at one frame per six seconds.
  const media = Buffer.from(
    'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAMjEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEoTbuMU6uEHFO7a1OsggMN7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuMS4xMDBXQYxMYXZmNjEuMS4xMDBEiYhA7UwAAAAAABZUrmvNrgEAAAAAAABE14EBc8WIy4fr26PYi56cgQAitZyDdW5kiIEAhoVWX1ZQOYOBASPjg4UBZaC8AOCUsIFauoGgmoECVbCIVbeBAlW4gQISVMNn/nNzn2PAgGfImUWjh0VOQ09ERVJEh4xMYXZmNjEuMS4xMDBzc9ljwItjxYjLh+vbo9iLnmfIpEWjh0VOQ09ERVJEh5dMYXZjNjEuMy4xMDAgbGlidnB4LXZwOWfIoUWjiERVUkFUSU9ORIeTMDA6MDE6MDAuMDAwMDAwMDAwAB9DtnW054EAo6+BAACAgkmDQgAFkAn2ADgkHBhKAAAwYAAAZz///uYPH///0jH///4/B1GK0D3PAB9DtnWc54IXcKOWgQAAAIYAQJKcAFAAAANgAABZOUbQAB9DtnWc54Iu4KOWgQAAAIYAQJKcAE7gAANgAABZOUbQAB9DtnWc54JGUKOWgQAAAIYAQJKcAFAAAANgAABZOUbQAB9DtnWc54JdwKOWgQAAAIYAQJKcAE1AAANgAABZOUbQAB9DtnWc54J1MKOWgQAAAIYAQJKcAFAAAANgAABZOUbQAB9DtnWc54KMoKOWgQAAAIYAQJKcAE7gAANgAABZOUbQAB9DtnWc54KkEKOWgQAAAIYAQJKcAFAAAANgAABZOUbQAB9DtnWc54K7gKOWgQAAAIYAQJKcAEogAANgAABZOUbQAB9DtnWc54LS8KOWgQAAAIYAQJKcAFAAAANgAABZOUbQABxTu2uRu4+zgQC3iveBAfGCAavwgQM=',
    'base64',
  );
  const videos = require('./videos.json');
  const selectors = [
    '#video-dialog',
    '.video-heading',
    '#video-title',
    '#video-reference',
    '#video-description',
    '.video-carousel',
    '.video-screen',
    '#video-stage',
    '#video-stage video',
    '#video-previous',
    '#video-next',
    '#video-previous img',
    '#video-next img',
    '.video-footer',
    '#video-credit',
    '#video-info',
    '#video-status',
    '#video-seek',
    '#video-play',
    '#video-mute',
    '#video-fullscreen',
    '#video-close',
    '#video-position',
  ];
  for (const viewport of [
    { width: 1280, height: 850 },
    { width: 768, height: 800 },
    { width: 390, height: 844 },
    { width: 375, height: 844 },
    { width: 360, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
  ]) {
    const context = await browser.newContext({
      viewport,
      hasTouch: viewport.width < 900,
      reducedMotion: viewport.width === 1280 ? 'no-preference' : 'reduce',
    });
    try {
      const page = await context.newPage();
      if (process.env.CHURCHTREE_TEST_CPU_THROTTLING_RATE) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', {
          rate: Number(process.env.CHURCHTREE_TEST_CPU_THROTTLING_RATE),
        });
      }
      const errors = [];
      let failVideo = false;
      let releaseInitialLoad;
      const initialLoad = new Promise((resolve) => {
        releaseInitialLoad = resolve;
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('https://storage.googleapis.com/**', async (route) => {
        await initialLoad;
        // Keep the response pending long enough to sample rendered loading frames.
        await page.evaluate(async () => {
          for (let frame = 0; frame < 3; frame++) {
            await new Promise(requestAnimationFrame);
          }
        });
        if (route.request().resourceType() === 'image')
          return route.fulfill({ contentType: 'image/svg+xml', body: poster });
        if (failVideo) return route.abort();
        return route.fulfill({ contentType: 'video/webm', body: media });
      });
      await page.goto(base + '/word-made-fire/');
      await assertSongTileLayout(page, viewport);
      const watches = page.locator('.watch-video');
      assert.equal(await watches.count(), videos.length);
      const order = await watches.evaluateAll((buttons) =>
        buttons.map((button) => ({
          title: button.dataset.title,
          src: button.dataset.videoSrc,
          poster: button.dataset.videoPoster,
        })),
      );
      await watches.first().click();
      const scrollbar = await page.locator('#video-dialog').evaluate((dialog) => {
        const style = getComputedStyle(dialog);
        return {
          width: style.scrollbarWidth,
          reserved:
            dialog.offsetWidth -
            dialog.clientWidth -
            parseFloat(style.borderLeftWidth) -
            parseFloat(style.borderRightWidth),
        };
      });
      assert.equal(scrollbar.width, 'none', 'The player has no visible scrollbar');
      assert.equal(scrollbar.reserved, 0, 'The dialog reserves no horizontal scrollbar gutter');
      await page.evaluate((selectors) => {
        window.videoFrames = [];
        window.sampleVideo = () => {
          const dialog = document.querySelector('#video-dialog');
          return Object.fromEntries(
            selectors
              .map((selector) => {
                const element = document.querySelector(selector);
                // Neighbor buttons are measured separately; ignore intentional poster hover transforms.
                if (element instanceof HTMLImageElement) {
                  return [selector, [element.offsetLeft, element.offsetTop, element.offsetWidth, element.offsetHeight]];
                }
                const rect = element.getBoundingClientRect();
                return [selector, [rect.x, rect.y, rect.width, rect.height]];
              })
              .concat([['scroll', [dialog.scrollTop]]]),
          );
        };
        window.recordVideo = true;
        const tick = () => {
          if (!window.recordVideo) return;
          window.videoFrames.push(window.sampleVideo());
          requestAnimationFrame(tick);
        };
        window.startVideoFrames = () => {
          window.videoFrames = [window.sampleVideo()];
          window.recordVideo = true;
          requestAnimationFrame(tick);
        };
        window.startVideoFrames();
      }, selectors);
      assert(
        await page.locator('video').evaluate((video) => video.readyState === 0),
        'Sample unloaded geometry before allowing poster or metadata responses',
      );
      await page.evaluate(() => new Promise(requestAnimationFrame));
      releaseInitialLoad();
      const assertStable = async (label) => {
        const frames = await page.evaluate(() => {
          window.recordVideo = false;
          return window.videoFrames;
        });
        assert(frames.length > 2, 'Measure rendered transition frames, not just end states');
        let maximum = 0;
        for (const selector of [...selectors, 'scroll']) {
          for (let axis = 0; axis < frames[0][selector].length; axis++) {
            const values = frames.map((frame) => frame[selector][axis]);
            const drift = Math.max(...values) - Math.min(...values);
            maximum = Math.max(maximum, drift);
            assert(
              drift <= 0.5,
              `${viewport.width}x${viewport.height} ${label}: ${selector}[${axis}] shifted ${drift}px`,
            );
          }
        }
        console.log(`Video layout ${viewport.width}x${viewport.height} ${label}: max drift ${maximum}px`);
      };
      const startSettledVideoFrames = async () => {
        await page.waitForFunction(
          () =>
            !document
              .querySelector('#video-dialog')
              .getAnimations({ subtree: true })
              .some((animation) => animation instanceof CSSTransition && animation.playState !== 'finished'),
          null,
          { timeout: 5000 },
        );
        await page.evaluate(() => window.startVideoFrames());
      };
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      for (let index = 1; index <= order.length; index++) {
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('#video-title').textContent(), order[index % order.length].title);
        await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await assertStable('loading + keyboard + wraparound');
      // Establish the intentional hover/focus pose before comparing click transitions.
      const next = page.locator('#video-next');
      await next.click({ position: { x: 10, y: 10 } });
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await startSettledVideoFrames();
      await next.click({ position: { x: 10, y: 10 } });
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await assertStable('Next click');
      await page.locator('#video-previous').hover();
      await page.locator('#video-previous').focus();
      await page.mouse.move(0, 0);
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await startSettledVideoFrames();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await assertStable('Previous activation');
      // Scrolling is ordinary dialog scrolling, not an additional browsing gesture.
      const position = await page.locator('#video-position').textContent();
      await page.mouse.move(viewport.width / 2, viewport.height / 2);
      await page.locator('#video-dialog').evaluate((dialog) => {
        window.videoWheelSettled = false;
        // A wheel gesture only emits scrollend when the dialog can move.
        const canScroll = dialog.scrollTop < dialog.scrollHeight - dialog.clientHeight - 1;
        const markSettled = () => {
          window.videoWheelSettled = true;
        };
        dialog.addEventListener(canScroll ? 'scrollend' : 'wheel', markSettled, { once: true });
      });
      await page.mouse.wheel(0, 180);
      await page.waitForFunction(() => window.videoWheelSettled, null, { timeout: 5000 });
      assert.equal(await page.locator('#video-position').textContent(), position);
      await page.mouse.move(0, 0);
      await startSettledVideoFrames();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await assertStable('browsing after dialog scroll');
      await page.evaluate(() => window.startVideoFrames());
      await page.locator('video').evaluate((video) => video.dispatchEvent(new Event('ended')));
      await page.locator('#video-status').filter({ hasText: 'Video ended' }).waitFor();
      failVideo = true;
      await page.locator('video').evaluate((video) => {
        video.preload = 'auto';
        video.src += '&failure';
        video.load();
      });
      await page.locator('#video-status').filter({ hasText: 'Video unavailable' }).waitFor();
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await assertStable('ended message + native media failure');
      assert(
        await page
          .locator('#video-dialog')
          .evaluate(
            (dialog) =>
              dialog.scrollWidth <= dialog.clientWidth &&
              [...dialog.querySelectorAll('button, input, summary')].every(
                (control) =>
                  control.getBoundingClientRect().width >= 32 && control.getBoundingClientRect().height >= 24,
              ),
          ),
        'Controls retain reachable, unclipped touch targets',
      );
      assert(
        await page
          .locator('.video-footer')
          .evaluate((footer) =>
            [...document.querySelectorAll('.video-screen, #video-navigation button')].every(
              (element) => element.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top,
            ),
          ),
        'Neither flanking preview overlaps transport controls in short viewports',
      );
      await page.locator('#video-info summary').click();
      if (viewport.width === 390 || viewport.width === 844) {
        const undersizedCopy = await page.locator('#video-dialog').evaluate((dialog) =>
          [...dialog.querySelectorAll('*')].flatMap((element) => {
            const fontSize = parseFloat(getComputedStyle(element).fontSize);
            return fontSize < 11 && element.checkVisibility({ visibilityProperty: true })
              ? [...element.childNodes]
                  .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
                  .map((node) => `${fontSize}px: ${node.textContent.trim()}`)
              : [];
          }),
        );
        assert.deepEqual(undersizedCopy, [], `Readable dialog copy at ${viewport.width}x${viewport.height}`);
      }
      const description = await page.locator('#video-notes').textContent();
      assert(videos.some((video) => video.description === description));
      assert.match(await page.locator('#video-info').innerText(), /Suno AI/);
      assert(await page.locator('#video-source').isVisible());
      assert(await page.locator('#video-license').isVisible());
      await page.locator('#video-license').focus();
      assert(
        await page.locator('#video-license').evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return element === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
        }),
        'Short viewports can scroll to the final license link by keyboard',
      );
      failVideo = false;
      await page.locator('#video-next').evaluate((button) => button.focus({ preventScroll: true }));
      await page.keyboard.press('ArrowRight');
      await page.locator('video').evaluate((video) => video.play());
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await page.mouse.move(0, 0);
      await startSettledVideoFrames();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      assert(await page.locator('#video-info').evaluate((info) => info.open), 'Browsing keeps Video info open');
      await assertStable('browsing with Video info open');
      await page.keyboard.press('Escape');
      assert(await watches.first().evaluate((element) => element === document.activeElement));
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
}

async function testVideos(browser, base) {
  metadataTests();
  const html = fs.readFileSync(path.join(root, 'word-made-fire', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /data-video-(?:notes|offset)=|id="video-offset"/);
  const productionNotes = require('./video-production-notes.json');
  const { esc } = require('../shared/html-escape.js');
  for (const { songId, description } of require('./videos.json')) {
    assert(html.includes(`data-video-description="${esc(description)}"`), `Missing public description: ${songId}`);
    assert(!html.includes(esc(productionNotes[songId])), `Generated page exposes production notes: ${songId}`);
  }
  for (const viewport of [
    { width: 1280, height: 850 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 900, reducedMotion: 'reduce' });
    context.setDefaultTimeout(15000);
    try {
      const page = await context.newPage();
      // Avoid depending on the headless browser's empty generated WebM fixture.
      await page.addInitScript(() => {
        const nativePlay = HTMLMediaElement.prototype.play;
        const nativePause = HTMLMediaElement.prototype.pause;
        HTMLMediaElement.prototype.play = function () {
          if (this.tagName !== 'VIDEO') return nativePlay.call(this);
          this.dataset.testPlayRequests = String(Number(this.dataset.testPlayRequests || 0) + 1);
          this.dataset.testPlaying = 'true';
          Object.defineProperty(this, 'paused', {
            configurable: true,
            get: () => this.dataset.testPlaying !== 'true',
          });
          this.dispatchEvent(new Event('play'));
          return Promise.resolve();
        };
        HTMLMediaElement.prototype.pause = function () {
          if (this.tagName !== 'VIDEO') return nativePause.call(this);
          this.dataset.testPlaying = 'false';
          this.dispatchEvent(new Event('pause'));
        };
      });
      const errors = [];
      const requests = [];
      let failVideo = false;
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(base + '/word-made-fire/', (route) =>
        route.fulfill({ contentType: 'text/html', body: fixturePage() }),
      );
      await page.route('**/__fixture/**', (route) => {
        requests.push(route.request().url());
        if (route.request().url().endsWith('poster.svg'))
          return route.fulfill({ contentType: 'image/svg+xml', body: poster });
        if (failVideo) return route.abort();
        return route.fulfill({ contentType: 'video/webm', body: Buffer.alloc(0) });
      });
      await page.route('https://storage.googleapis.com/**', (route) =>
        route.fulfill({ contentType: 'audio/wav', body: audioFixture() }),
      );
      await page.goto(base + '/word-made-fire/');
      const watches = page.locator('.watch-video');
      const audio = page.locator('#library-audio');
      const dialog = page.getByRole('dialog');
      const close = page.getByRole('button', { name: 'Close video', exact: true });
      assert.equal(await watches.count(), 2);
      for (const watch of await watches.all()) {
        const text = (await watch.innerText()).trim();
        const name = await watch.getAttribute('aria-label');
        assert(text && name?.includes(text), `Watch button name "${name}" must contain "${text}"`);
        assert.equal(await watch.and(page.getByRole('button', { name, exact: true })).count(), 1);
      }
      assert.equal(await page.locator('.song-card:not(:has(.watch-video))').count(), data.songs.length - 2);
      assert.equal(await page.locator('video').count(), 0);
      assert.equal(await page.locator('#video-status').textContent(), 'Press play to watch.');
      assert.deepEqual(requests, [], 'No video or poster request before Watch');
      assert(
        await page.locator('.song-card:has(.watch-video)').evaluateAll((cards) =>
          cards.every((card) => {
            const bounds = card.getBoundingClientRect();
            return [...card.querySelectorAll('.song-controls button')].every((button) => {
              const box = button.getBoundingClientRect();
              return box.width >= 32 && box.height >= 32 && box.left >= bounds.left && box.right <= bounds.right;
            });
          }),
        ),
        'Watch and Play remain unclipped touch targets on narrow cards',
      );
      await page.locator('.open-player').first().click();
      await page.waitForFunction(() => !document.querySelector('audio').paused);
      const audioState = await audio.evaluate((element) => ({ src: element.src, time: element.currentTime }));
      const queue = await page.locator('#player-queue').textContent();
      await watches.first().click();
      const scroll = await page.evaluate(() => scrollY);
      await dialog.waitFor();
      const video = page.locator('video');
      assert.equal(await video.getAttribute('preload'), 'none');
      await page.waitForFunction(() => document.querySelector('video').dataset.testPlayRequests === '1');
      assert.equal(await video.getAttribute('data-test-play-requests'), '1');
      assert.equal(await page.locator('#video-status').textContent(), '');
      assert(!(await dialog.innerText()).includes('Audio stays paused when you close.'));
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2');
      const nextVideo = page.locator('#video-next');
      const previousVideo = page.locator('#video-previous');
      for (const control of [nextVideo, previousVideo]) {
        assert.equal(
          await control.locator('img').getAttribute('src'),
          await watches.nth(1).getAttribute('data-video-poster'),
        );
        assert.equal(
          await control.locator('.video-adjacent-title').textContent(),
          await watches.nth(1).getAttribute('data-title'),
        );
        const posterBox = await control.locator('img').boundingBox();
        const currentBox = await video.boundingBox();
        assert(posterBox.x >= 0 && posterBox.x + posterBox.width <= viewport.width);
        assert(posterBox.y >= 0 && posterBox.y + posterBox.height <= viewport.height);
        assert(currentBox.width * currentBox.height > posterBox.width * posterBox.height * 2.4);
        assert(
          posterBox.x + posterBox.width < currentBox.x || posterBox.x > currentBox.x + currentBox.width,
          'Both neighbor posters flank, rather than obscure, the current video',
        );
      }
      assert.equal(await video.evaluate((element) => getComputedStyle(element).animationName), 'none');
      const retiredVideo = await video.elementHandle();
      await nextVideo.click();
      assert.equal(await page.locator('video').count(), 1);
      assert.equal(await retiredVideo.evaluate((element) => element.isConnected), false);
      assert.equal(await retiredVideo.getAttribute('src'), null);
      assert.equal(await retiredVideo.getAttribute('poster'), null);
      assert.equal(await retiredVideo.getAttribute('data-test-playing'), 'false');
      assert.equal(await page.locator('#video-position').textContent(), '2 / 2');
      assert.equal(await page.locator('#video-title').textContent(), await watches.nth(1).getAttribute('data-title'));
      assert.equal(await page.locator('#video-status').textContent(), 'Press play to watch.');
      await retiredVideo.evaluate((element) => element.dispatchEvent(new Event('ended')));
      assert.equal(await page.locator('#video-status').textContent(), 'Press play to watch.');
      await retiredVideo.dispose();
      assert(await nextVideo.evaluate((element) => element === document.activeElement));
      assert.equal(await video.getAttribute('data-test-play-requests'), null);
      await nextVideo.click();
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2', 'Next wraps in catalog order');
      assert.equal(await video.getAttribute('data-test-play-requests'), null, 'Paused browsing stays paused');
      await previousVideo.click();
      assert.equal(await page.locator('#video-position').textContent(), '2 / 2', 'Previous wraps in catalog order');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.locator('#video-position').textContent(), '2 / 2');
      await previousVideo.click();
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2');
      await page.locator('#video-play').click();
      assert.equal(await page.locator('#video-play').getAttribute('aria-label'), 'Pause video');
      await page.locator('#video-mute').click();
      await page.getByRole('button', { name: 'Unmute video', exact: true }).waitFor();
      assert.equal(await page.locator('#video-mute').getAttribute('aria-pressed'), 'true');
      await page.locator('#video-play').click();
      assert.equal(await page.locator('#video-play').getAttribute('aria-label'), 'Play video');
      await page.locator('#video-poster-play').click();
      await video.evaluate((element) => {
        Object.defineProperty(element, 'duration', { value: 30 });
        element.dispatchEvent(new Event('loadedmetadata'));
      });
      await page.locator('#video-seek').fill('10');
      assert.equal(await video.evaluate((element) => element.currentTime), 10);
      await page.locator('#video-seek').focus();
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2', 'Seek keys do not browse');
      await video.focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2', 'Native video keys stay native');
      await close.focus();
      assert.equal(await video.getAttribute('data-test-play-requests'), '2');
      for (const control of [nextVideo, previousVideo]) {
        const bounds = await control.boundingBox();
        assert(bounds.width >= 32 && bounds.height >= 32);
        assert(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width);
        assert(
          bounds.y >= 0 && bounds.y + bounds.height <= viewport.height,
          `Navigation bounds ${bounds.y} to ${bounds.y + bounds.height} exceed ${viewport.width}x${viewport.height}`,
        );
      }
      assert.match(await dialog.innerText(), /2-second preview/);
      assert.equal(await page.locator('#video-credit').textContent(), 'Synthetic local playback fixture.');
      assert(await page.locator('#video-credit').isVisible());
      assert(!(await page.locator('#video-info').evaluate((element) => element.open)));
      assert.equal(await page.locator('#video-source').getAttribute('href'), 'https://example.com/footage');
      assert.equal(await page.locator('#video-license').getAttribute('href'), 'https://example.com/license');
      assert(await audio.evaluate((element) => element.paused));
      assert.equal(await page.locator('#player-play').getAttribute('aria-label'), 'Play');
      assert.equal(await audio.evaluate((element) => element.src), audioState.src);
      assert((await audio.evaluate((element) => element.currentTime)) >= audioState.time);
      assert.equal(await page.locator('#player-queue').textContent(), queue);
      assert(await close.evaluate((element) => element === document.activeElement));
      const infoSummary = page.locator('#video-info summary');
      await infoSummary.focus();
      await page.keyboard.press('Enter');
      assert(await page.locator('#video-notes').isVisible());
      assert.equal(await page.locator('#video-notes').textContent(), 'A quiet lakeside campfire.');
      assert.equal(await page.locator('#video-offset').count(), 0);
      assert(!(await dialog.innerText()).includes('Not a production video.'));
      await page.keyboard.press('Enter');
      await close.focus();
      assert.equal(await video.getAttribute('autoplay'), null);
      assert.notEqual(await video.getAttribute('playsinline'), null);
      const box = await video.boundingBox();
      assert(box.width >= 64 && box.x >= 0 && box.x + box.width <= viewport.width);
      assert(box.height > 100 && box.y + box.height <= viewport.height);
      assert(await close.evaluate((element) => element.getBoundingClientRect().top >= 0));
      await page.keyboard.press('Tab');
      assert(await dialog.evaluate((element) => element.contains(document.activeElement)));
      await video.evaluate((element) => element.play());
      assert.equal(await video.getAttribute('data-test-play-requests'), '3');
      assert(await audio.evaluate((element) => element.paused));
      await audio.evaluate((element) => element.play());
      await page.waitForFunction(() => document.querySelector('video').dataset.testPlaying === 'false');
      await video.evaluate((element) => element.play());
      await page.waitForFunction(() => document.querySelector('audio').paused);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => !document.querySelector('video'));
      assert.equal(await page.locator('video').count(), 0);
      assert(await watches.first().evaluate((element) => element === document.activeElement));
      assert.equal(await page.evaluate(() => scrollY), scroll);
      assert(await audio.evaluate((element) => element.paused), 'Closing never resumes audio unexpectedly');
      requests.length = 0;
      await watches.nth(1).click();
      assert.match(await dialog.innerText(), /Full video/);
      assert.equal(await page.locator('#video-notes').textContent(), 'The full lyric video.');
      assert(!(await page.locator('#video-source').isVisible()));
      assert.equal(await page.locator('#video-source').getAttribute('href'), null);
      assert.equal(await page.locator('#video-license').getAttribute('href'), null);
      assert.equal(await page.locator('video').getAttribute('preload'), 'none');
      assert(
        await page.locator('video').evaluate((element) => element.paused),
        'Full videos remain paused when opened',
      );
      assert.equal(await page.locator('video').getAttribute('data-test-play-requests'), null);
      assert(
        !requests.some((url) => url.endsWith('video.webm')),
        'Full videos wait for native Play before video bytes',
      );
      failVideo = true;
      await page.locator('video').evaluate((element) => {
        element.src += '?failure';
        element.load();
      });
      await page.locator('#video-status').filter({ hasText: 'Video unavailable' }).waitFor();
      await close.click();
      await page.waitForFunction(() => !document.querySelector('video'));
      failVideo = false;
      await watches.nth(1).click();
      await page.locator('video').evaluate((element) => element.play());
      assert.equal(await page.locator('video').getAttribute('data-test-play-requests'), '1');
      await page.locator('#video-mute').click();
      await nextVideo.click();
      assert.equal(await page.locator('#video-position').textContent(), '1 / 2');
      assert.equal(await page.locator('video').getAttribute('data-test-play-requests'), '1');
      assert(await page.locator('video').evaluate((element) => element.muted));
      assert.equal(await page.locator('#video-play').getAttribute('aria-label'), 'Pause video');
      await close.click();
      await page.waitForFunction(() => !document.querySelector('video'));
      assert(await watches.nth(1).evaluate((element) => element === document.activeElement));
      await page.locator('#player-play').click();
      await page.waitForFunction(() => !document.querySelector('audio').paused);
      assert.deepEqual(errors, []);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    } finally {
      await context.close();
    }
  }
}

async function preview() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });
  let fixture;
  try {
    fixture = await mediaFixture(browser);
  } finally {
    await browser.close();
  }
  const server = require('../scripts/test-server.cjs')(root);
  const serve = server.listeners('request')[0];
  server.removeAllListeners('request');
  server.on('request', (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/word-made-fire/' || pathname === '/word-made-fire/index.html') {
      response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
      response.end(fixturePage());
    } else if (pathname === '/word-made-fire/__fixture/video.webm') {
      response.writeHead(200, { 'Content-Type': 'video/webm' });
      response.end(fixture);
    } else if (pathname === '/word-made-fire/__fixture/poster.svg') {
      response.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      response.end(poster);
    } else serve(request, response);
  });
  server.listen(0, '127.0.0.1', () =>
    console.log(`Local-only fixture demo: http://127.0.0.1:${server.address().port}/word-made-fire/`),
  );
}

module.exports = testVideos;
module.exports.layoutTests = layoutTests;
if (require.main === module) {
  const run =
    process.argv[2] === '--preview'
      ? preview
      : () =>
          require('../scripts/browser-test.cjs')(root, ({ browser, base }) =>
            (process.argv[2] === '--layout' ? layoutTests : testVideos)(browser, base),
          );
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
