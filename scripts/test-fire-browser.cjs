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
    await style.selectOption('Electronic Rock');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.getByRole('status').innerText(), /^1 of /);
    const filteredUrl = page.url();
    await query.focus();
    await page.keyboard.press('Enter');
    assert.equal(page.url(), filteredUrl, 'Enter does not submit/reload the filter form');
    assert.equal(await query.inputValue(), 'Jas. 1:3');
    assert.equal(await style.inputValue(), 'Electronic Rock');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await style.selectOption('Dubstep');
    assert.equal(await page.locator('.song-card:visible').count(), 0);
    assert(await page.locator('#no-songs').isVisible());
    await page.getByRole('button', {name: 'Clear filters', exact: true}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await query.inputValue(), '');
    assert.equal(await style.inputValue(), '');
    assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
    assert(!await page.locator('#no-songs').isVisible());
    assert(await page.getByText('Verse reference unconfirmed', {exact: true}).first().isVisible());
    if (size.width !== 1440) return;

    const requests = [];
    await page.route('https://suno.com/**', route => {
        requests.push(route.request().url());
        return route.abort();
    });
    const load = cards.first().getByRole('button', {name: /^Load player/});
    await load.focus();
    await page.keyboard.press('Enter');
    const frame = cards.first().locator('iframe');
    assert.equal(await frame.count(), 1);
    assert.equal(await frame.getAttribute('src'), 'https://suno.com/embed/' + data.songs[0].id);
    assert.equal(await frame.getAttribute('allow'), 'encrypted-media');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-popups');
    assert.equal(await frame.getAttribute('referrerpolicy'), 'no-referrer');
    await cards.first().getByRole('button', {name: /^Unload player/}).click();
    assert.equal(await page.locator('iframe').count(), 0);
    await cards.first().getByRole('button', {name: /^Load player/}).click();
    await query.fill('James');
    assert.equal(await page.locator('iframe').count(), 0, 'Filtering a playing card removes its player');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert(await cards.first().getByRole('button', {name: /^Load player/}).isVisible());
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
        page.on('console', message => {
            if (message.type() === 'error') console.error('Live embed console:', message.text());
        });
        const first = page.locator('.song-card').first();
        await first.getByRole('button', {name: /^Load player/}).click();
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
            console.error('Live embed media state:', await audio.evaluate(a => ({paused: a.paused, time: a.currentTime, duration: a.duration, readyState: a.readyState, error: a.error?.code})));
            throw error;
        }
        const before = await audio.evaluate(a => ({time: a.currentTime, duration: a.duration, readyState: a.readyState}));
        await embeddedFrame.waitForFunction(time => document.querySelector('audio').currentTime > time + 1, before.time);
        const after = await audio.evaluate(a => ({time: a.currentTime, duration: a.duration, paused: a.paused, error: a.error?.code || null}));
        fs.writeFileSync(path.join(output, 'fire-live-playback.json'), JSON.stringify({url: embeddedFrame.url(), before, after}, null, 2));
        await first.screenshot({path: path.join(output, 'fire-live-player.png')});
        await first.getByRole('button', {name: /^Unload player/}).click();
        console.log('Actual cross-origin sandboxed Suno embed: no autoplay, play and advancing streamed media passed');
    }
};
