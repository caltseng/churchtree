const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const data = require('../word-made-fire/data.cjs');
module.exports = async function testFire(page, base, size, output) {
    const cards = page.locator('.song-card');
    assert.equal(await cards.count(), data.songs.length);
    assert.equal(await cards.locator('a').count(), data.songs.length);
    assert.equal(await page.locator('iframe').count(), 0, 'No unsolicited player load');
    assert.deepEqual(await cards.locator('a').evaluateAll(links => links.map(a => a.href)),
        data.songs.map(song => 'https://suno.com/song/' + song.id));
    const query = page.getByRole('searchbox', {name: 'Bible reference'});
    const style = page.getByLabel('Style', {exact: true});
    await query.fill('Jas. 1:3');
    await style.selectOption('electronic rock');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.getByRole('status').innerText(), /^1 of /);
    const filteredUrl = page.url();
    await query.focus();
    await page.keyboard.press('Enter');
    assert.equal(page.url(), filteredUrl, 'Enter does not submit/reload the filter form');
    assert.equal(await query.inputValue(), 'Jas. 1:3');
    assert.equal(await style.inputValue(), 'electronic rock');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await style.selectOption('dubstep');
    assert.equal(await page.locator('.song-card:visible').count(), 0);
    assert(await page.locator('#no-songs').isVisible());
    await page.getByRole('button', {name: 'Clear filters', exact: true}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await query.inputValue(), '');
    assert.equal(await style.inputValue(), '');
    assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
    assert(!await page.locator('#no-songs').isVisible());
    await query.fill('Jer 29:7');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.locator('.song-card:visible .song-front').innerText(), /Jeremiah 29:7.*Owner-requested NIV/s);
    await query.fill('Ezekiel 34:16');
    assert.equal(await page.locator('.song-card:visible').count(), 2, 'Both Shepherd recordings share the requested passage');
    await query.fill('2 Corinthians 12:9');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.locator('.song-card:visible h3').innerText(), /My Grace is Sufficient/);
    await query.fill('Colossians');
    assert.equal(await page.locator('.song-card:visible').count(), 0, 'Unmatched translation variants are not fabricated songs');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert.match(await page.locator('#playback-gap').innerText(), /One-click playback.*unavailable/);
    assert.equal(await page.locator('.owner-requests > ol > li').count(), 15);
    assert.match(await page.locator('.fire-tagline').innerText(), /Were not our hearts burning within us.*Luke 24:32/s);
    assert(await page.locator('.fire-brand span, #fire-title, .fire-footer > span').evaluateAll(elements => elements.every(element => {
        const style = getComputedStyle(element);
        return style.fontFamily.startsWith('Georgia') && style.fontStyle === 'italic' && style.fontWeight === '400';
    })), 'Selected Georgia italic 400 branding is consistent without replacing the icon');
    const firstCard = cards.first();
    const dimensions = await firstCard.boundingBox();
    assert(dimensions.height <= 230, 'Idle card remains compact: ' + dimensions.height);
    for (const target of await firstCard.locator('button:visible, summary, .song-link').all()) {
        assert((await target.boundingBox()).height >= 44, 'Compact controls retain touch targets');
    }
    const details = firstCard.locator('.song-details');
    const initialHeight = dimensions.height;
    if (size.width === 1440) {
        await firstCard.hover();
        assert(await details.evaluate(d => d.open), 'Hover reveals reverse metadata');
    }
    await details.locator('summary').focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    assert(await details.evaluate(d => d.open), 'Keyboard disclosure reveals metadata');
    assert.equal((await firstCard.boundingBox()).height, initialHeight, 'Disclosure preserves compact dimensions');
    await page.keyboard.press('Escape');
    assert(!await details.evaluate(d => d.open));
    await details.locator('summary').click();
    assert(await details.evaluate(d => d.open), 'Touch/click disclosure works');
    await details.locator('summary').click();
    assert(!await details.evaluate(d => d.open));
    await page.emulateMedia({reducedMotion: 'reduce'});
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert(await details.evaluate(d => d.open));
    assert(await firstCard.evaluate(card => card.getAnimations({subtree: true}).length === 0), 'Reduced-motion disclosure never animates');
    await page.keyboard.press('Escape');
    await page.emulateMedia({reducedMotion: 'no-preference'});
    if (size.width !== 1440) return;

    const requests = [];
    await page.route('https://suno.com/**', route => {
        requests.push(route.request().url());
        return route.fulfill({contentType: 'text/html', body: '<!doctype html><button>Provider control fixture</button>'});
    });
    const load = cards.first().getByRole('button', {name: /^Play\b/});
    await load.focus();
    await page.keyboard.press('Enter');
    const frame = cards.first().locator('iframe');
    assert.equal(await frame.count(), 1);
    assert.equal(await frame.getAttribute('src'), 'https://suno.com/embed/' + data.songs[0].id);
    assert.equal(await frame.getAttribute('allow'), 'encrypted-media');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-popups');
    assert.equal(await frame.getAttribute('referrerpolicy'), 'no-referrer');
    await frame.waitFor({state: 'visible'});
    await page.waitForFunction(() => document.querySelector('.player-status').textContent.includes('cannot be observed'));
    const originalFrame = await frame.elementHandle();
    await firstCard.locator('.song-details summary').click();
    assert(await frame.evaluate((element, original) => element === original, originalFrame), 'Details never recreate the iframe');
    assert(await firstCard.getByRole('button', {name: /^Close player/}).isVisible(), 'Playback controls remain accessible behind reverse metadata');
    assert(await frame.isVisible());
    await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', {
        origin: 'https://suno.com', data: {type: 'playing', playing: true}
    })));
    assert.equal(await page.locator('.playing, [data-playing="true"], .fire-ambience').count(), 0, 'Unverified messages never fake playing/flames');
    await cards.first().getByRole('button', {name: /^Close player/}).click();
    assert.equal(await page.locator('iframe').count(), 0);
    await cards.first().getByRole('button', {name: /^Play\b/}).click();
    await page.frameLocator('.song-card iframe').getByRole('button', {name: 'Provider control fixture'}).waitFor();
    await query.fill('James');
    assert.equal(await page.locator('iframe').count(), 0, 'Filtering a playing card removes its player');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert(await cards.first().getByRole('button', {name: /^Play\b/}).isVisible());
    assert.equal(requests.length, 2, 'Exactly one provider navigation per Play; metadata makes no requests');
    await page.unroute('https://suno.com/**');
    await page.route('https://suno.com/**', route => route.abort());
    await load.click();
    if (process.env.FIRE_LIVE_SUNO !== '1') {
        await page.clock.install();
        await page.clock.fastForward(16000);
    } else {
        await firstCard.getByRole('button', {name: /^Retry player/}).waitFor({timeout: 20000});
    }
    assert.match(await firstCard.locator('.player-status').innerText(), /cannot be verified|cannot be observed|could not load/);
    assert(!/Playing|Now playing/.test(await firstCard.locator('.player-status').innerText()), 'A failed navigation load is never playback');
    assert(await firstCard.getByRole('button', {name: /^Retry player/}).isVisible());
    await firstCard.getByRole('button', {name: /^Retry player/}).click();
    assert.equal(await frame.count(), 1);
    await firstCard.getByRole('button', {name: /^Close player/}).click();
    if (process.env.FIRE_LIVE_SUNO !== '1') await page.clock.resume();
    await page.unroute('https://suno.com/**');

    // Mutate one actual record's metadata to exercise the editable unknown path.
    await page.route(base + '/word-made-fire/', async route => {
        const response = await route.fetch();
        const html = (await response.text()).replace(/data-styles="[^"]*"/, 'data-styles="[]"');
        await route.fulfill({response, body: html});
    });
    await page.goto(base + '/word-made-fire/');
    await page.getByLabel('Style', {exact: true}).selectOption('__unknown');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
    await page.unroute(base + '/word-made-fire/');
    await page.goto(base + '/word-made-fire/');

    if (process.env.FIRE_LIVE_SUNO === '1') {
        // A fresh page keeps provider timers separate from the mocked loading-timeout check.
        const liveContext = await page.context().browser().newContext({viewport: size});
        page = await liveContext.newPage();
        try {
        await page.goto(base + '/word-made-fire/');
        page.on('console', message => {
            if (message.type() === 'error') console.error('Live embed console:', message.text());
        });
        const first = page.locator('.song-card').first();
        await first.getByRole('button', {name: /^Play\b/}).click();
        const player = page.frameLocator('.song-card iframe');
        const audio = player.locator('audio');
        await audio.waitFor({state: 'attached', timeout: 60000});
        assert(await audio.evaluate(a => a.paused && a.currentTime === 0), 'Embed does not autoplay');
        await player.locator('button').first().click();
        const embeddedFrame = page.frames().find(frame => frame.url().startsWith('https://suno.com/embed/'));
        try { await embeddedFrame.waitForFunction(() => {
            const a = document.querySelector('audio');
            return a && !a.paused && a.currentTime > 1 && a.readyState >= 3 && !a.error;
        }, null, {timeout: 60000}); } catch (error) {
            const state = await audio.evaluate(a => ({paused: a.paused, time: a.currentTime, duration: a.duration, readyState: a.readyState, error: a.error?.code}));
            fs.writeFileSync(path.join(output, 'fire-live-failure.json'), JSON.stringify({url: embeddedFrame.url(), state}, null, 2));
            await first.screenshot({path: path.join(output, 'fire-live-failure.png')});
            console.error('Live embed media state:', state);
            throw error;
        }
        const before = await audio.evaluate(a => ({time: a.currentTime, duration: a.duration, readyState: a.readyState}));
        await embeddedFrame.waitForFunction(time => document.querySelector('audio').currentTime > time + 1, before.time);
        const after = await audio.evaluate(a => ({time: a.currentTime, duration: a.duration, paused: a.paused, error: a.error?.code || null}));
        fs.writeFileSync(path.join(output, 'fire-live-playback.json'), JSON.stringify({url: embeddedFrame.url(), before, after}, null, 2));
        await first.screenshot({path: path.join(output, 'fire-live-player.png')});
        await first.locator('.song-details summary').click();
        assert(await audio.evaluate(a => !a.paused), 'Reverse metadata does not stop actual streaming audio');
        await player.locator('button').first().click();
        assert(await audio.evaluate(a => a.paused), 'Real provider pause works');
        await first.locator('.song-details summary').click();
        assert(await audio.evaluate(a => a.paused), 'Metadata does not restart paused audio');
        await player.locator('button').first().click();
        await embeddedFrame.waitForFunction(() => !document.querySelector('audio').paused);
        assert.equal(await page.locator('.playing, [data-playing="true"], .fire-ambience').count(), 0, 'No fabricated parent state during true playback');
        await first.getByRole('button', {name: /^Close player/}).click();
        console.log('Actual cross-origin sandboxed Suno embed: no autoplay, play and advancing streamed media passed');
        } finally { await liveContext.close(); }
    }
};
