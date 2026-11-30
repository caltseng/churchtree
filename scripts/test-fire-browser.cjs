const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const data = require('../word-made-fire/data.cjs');
const catalog = require('../word-made-fire/catalog.js');
const images = require('../assets/word-made-fire/optimized/manifest.json');
module.exports = async function testFire(page, base, size, output) {
    const cards = page.locator('.song-card');
    assert.equal(await cards.count(), data.songs.length);
    assert.equal(await cards.locator('a').count(), data.songs.length);
    assert.equal(await page.locator('iframe').count(), 0, 'No unsolicited player load');
    assert.deepEqual(await cards.locator('a').evaluateAll(links => links.map(a => a.href)),
        data.songs.map(song => 'https://suno.com/song/' + song.id));
    await page.waitForFunction(() => [...document.querySelectorAll('.song-artwork')].every(image => image.complete && image.naturalWidth > 0));
    assert.deepEqual(await cards.locator('.song-artwork').evaluateAll(images => images.map(image => ({
        path: new URL(image.src).pathname, version: new URL(image.src).search,
        alt: image.alt, loaded: image.complete && image.naturalWidth > 100
    }))), data.songs.map(song => ({
        path: '/' + images.covers[song.id].file, version: '?v=' + images.covers[song.id].sha256,
        alt: song.title + ' artwork from Suno', loaded: true
    })), 'All 13 songs load their own genuine source artwork, not a generic or another track cover');
    const query = page.getByRole('searchbox', {name: 'Bible reference'});
    const style = page.getByLabel('Style', {exact: true});
    const book = page.getByRole('radiogroup', {name: 'Book of the Bible', exact: true});
    const filterToggle = page.getByRole('button', {name: 'Filters', exact: true});
    const openFilters = async () => {
        if (await filterToggle.getAttribute('aria-expanded') === 'false') await filterToggle.click();
    };
    const closeFilters = async () => {
        if (await filterToggle.getAttribute('aria-expanded') === 'true') await filterToggle.click();
    };
    assert.equal(await page.locator('#fire-filters-panel').isVisible(), false, 'Filters start collapsed');
    assert.equal(await page.getByRole('radio').count(), 0, 'Closed tiles are absent from the accessibility tree');
    await filterToggle.focus();
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => !document.activeElement.closest('#song-filters')), 'Closed filters have no keyboard stop');
    assert.equal(await page.locator('.fire-dock #fire-filters-toggle').count(), 1);
    assert.equal(await page.locator('.fire-dock nav a, .song-vinyl, .fire-motion-controls').count(), 0);
    assert.equal(await page.getByRole('heading', {name: 'Find a song', exact: true}).count(), 0);
    assert.equal(await page.locator('.song-waves').count(), data.songs.length);
    await openFilters();
    await query.focus();
    await query.press('Escape');
    assert.equal(await filterToggle.getAttribute('aria-expanded'), 'false');
    assert(await filterToggle.evaluate(element => element === document.activeElement), 'Escape restores header filter focus');
    await filterToggle.press('Enter');
    assert(await book.isVisible(), 'Keyboard opens docked filter panel');
    const selectBook = async name => {
        await openFilters();
        const tile = book.getByRole('radio', {name, exact: true}).locator('..');
        if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await tile.tap();
        else await tile.click();
    };
    const selectedBook = () => book.locator('input:checked').inputValue();
    const groups = catalog.bookCounts(data.songs);
    assert.equal(await page.locator('select#book-filter').count(), 0, 'Book dropdown replaced');
    assert.deepEqual(await book.locator('.book-group').evaluateAll(elements => elements.map(group => ({
        label: group.getAttribute('aria-label'), books: Array.from(group.querySelectorAll('input'), input => ({
            book: input.value, label: input.getAttribute('aria-label'), disabled: input.disabled,
            count: input.parentElement.querySelector('.book-count .sr-only').textContent
        }))
    }))), groups.map(group => ({
        label: group.label,
        books: group.books.map(({book, count}) => ({
            book, label: book, disabled: count === 0,
            count: count ? count + (count === 1 ? ' song' : ' songs') : 'no songs'
        }))
    })), 'All 66 names retain canonical counts; empty books are natively disabled');
    const labels = await book.locator('.book-group .book-tile-face > span:first-child').allTextContents();
    assert.equal(new Set(labels).size, 66, 'Recognizable abbreviations distinguish every book');
    assert(labels.every(label => label.length <= 7), 'Book names fit compact tiles');
    assert.deepEqual(labels.slice(0, 5), ['Gen', 'Exod', 'Lev', 'Num', 'Deut']);
    for (const tile of await book.locator('.book-tile-face').all()) {
        const bounds = await tile.boundingBox();
        assert(bounds.width >= 44 && bounds.height >= 44, 'Every book tile is a 44px touch target');
        assert(bounds.x >= 0 && bounds.x + bounds.width <= size.width, 'Book tile fits viewport');
    }
    assert.match(await page.locator('#book-help').innerText(), /whole song catalog/);
    const emptyBook = groups.flatMap(group => group.books).find(({count}) => count === 0).book;
    const emptyTile = book.getByRole('radio', {name: emptyBook, exact: true});
    assert(await emptyTile.isDisabled());
    await emptyTile.locator('..').scrollIntoViewIfNeeded();
    const emptyBounds = await emptyTile.locator('..').boundingBox();
    // Physical input verifies native rejection; locator actionability rejects disabled labels.
    if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
        await page.touchscreen.tap(emptyBounds.x + emptyBounds.width / 2, emptyBounds.y + emptyBounds.height / 2);
    } else {
        await page.mouse.click(emptyBounds.x + emptyBounds.width / 2, emptyBounds.y + emptyBounds.height / 2);
    }
    assert.equal(await selectedBook(), '', 'Clicking an empty book cannot change selection');
    for (const {book: name, count} of groups.flatMap(group => group.books)) {
        if (!count) continue;
        await selectBook(name);
        assert.equal(await book.locator('input:checked').count(), 1, 'Exactly one selected book');
        const expected = data.songs.filter(song => song.references.some(ref => ref.book === name));
        assert.equal(await page.locator('.song-card:visible').count(), count, name);
        assert.deepEqual(await page.locator('.song-card:visible h3 a').evaluateAll(links =>
            links.map(link => link.href)), expected.map(song => catalog.songUrl(song.id)), name + ' actual songs');
        assert.equal(await page.locator('#song-count').innerText(), count + ' of ' + data.songs.length + ' songs');
        assert.equal(await page.locator('#no-songs').isVisible(), count === 0);
    }
    await selectBook('All books');
    for (const {book: name, abbreviation} of groups.flatMap(group => group.books)) {
        await query.fill(name);
        const fullNames = await page.locator('.song-card:visible h3 a').evaluateAll(links => links.map(link => link.href));
        await query.fill(abbreviation);
        assert.deepEqual(await page.locator('.song-card:visible h3 a').evaluateAll(links => links.map(link => link.href)),
            fullNames, abbreviation + ' search equals full name');
    }
    await query.fill('');
    await query.focus();
    await page.keyboard.press('Shift+Tab');
    assert(await book.getByRole('radio', {name: 'All books', exact: true}).evaluate(element =>
        element === document.activeElement), 'Tab returns to the selected radio');
    assert(await book.locator('.book-tile:has(:focus-visible) .book-tile-face').evaluate(element =>
        getComputedStyle(element).outlineStyle !== 'none'), 'Book has visible keyboard focus');
    await page.keyboard.press('ArrowRight');
    const firstEnabled = groups.flatMap(group => group.books).find(({count}) => count > 0);
    assert.equal(await selectedBook(), firstEnabled.book, 'Native arrow-key selection skips disabled books');
    assert.equal(await page.locator('.song-card:visible').count(), firstEnabled.count);
    await page.keyboard.press('Tab');
    assert(await query.evaluate(element => element === document.activeElement), 'Single radio group tab stop');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert.equal(await selectedBook(), '');
    await selectBook('James');
    assert(await book.getByRole('radio', {name: 'James', exact: true}).isChecked());
    assert(await book.locator('.book-tile:has(:checked) .book-tile-face').evaluate(element =>
        getComputedStyle(element).backgroundColor === 'rgb(255, 138, 61)'), 'Selection is visibly highlighted');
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
    assert.equal(await selectedBook(), 'James');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await selectBook('Ezekiel');
    assert.equal(await page.locator('.song-card:visible').count(), 0, 'Book and reference constraints combine');
    await selectBook('All books');
    assert.equal(await query.inputValue(), 'Jas. 1:3', 'All clears only the book filter');
    assert.equal(await style.inputValue(), 'electronic rock');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await selectBook('James');
    await style.selectOption('dubstep');
    assert(!(await book.getByRole('radio', {name: 'James', exact: true}).isDisabled()), 'Temporary zero matches do not disable a populated book');
    assert.equal(await page.locator('.song-card:visible').count(), 0);
    assert(await page.locator('#no-songs').isVisible());
    await page.getByRole('button', {name: 'Clear filters', exact: true}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await query.inputValue(), '');
    assert.equal(await style.inputValue(), '');
    assert.equal(await selectedBook(), '');
    assert.equal(await page.locator('.song-card:visible').count(), data.songs.length);
    assert(!await page.locator('#no-songs').isVisible());
    await query.fill('Jer 29:7');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.locator('.song-card:visible .song-front').innerText(), /Jeremiah 29:7.*EDM/s);
    await query.fill('Ezekiel 34:16');
    assert.equal(await page.locator('.song-card:visible').count(), 2, 'Both Shepherd recordings share the requested passage');
    await query.fill('2 Corinthians 12:9');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    assert.match(await page.locator('.song-card:visible h3').innerText(), /My Grace is Sufficient/);
    await query.fill('Colossians');
    assert.equal(await page.locator('.song-card:visible').count(), 0, 'Unmatched translation variants are not fabricated songs');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert.match(await page.locator('#playback-gap').innerText(), /press Suno's play control/);
    assert.equal(await page.locator('.owner-requests').count(), 0);
    assert.equal(await page.locator('.niv-note').count(), 1);
    assert.match(await page.locator('footer .niv-note').innerText(), /NIV.*not been independently verified/);
    assert.equal((await page.locator('body').textContent()).match(/\bNIV\b/g).length, 1, 'Exactly one translation disclaimer, including collapsed content');
    assert(!/owner[- ](?:requested|supplied|provided)|recording text|snapshot|unmatched request/i.test(await page.locator('main').innerText()), 'Public copy has no internal bookkeeping or recording caveats');
    assert.match(await page.locator('.fire-tagline').innerText(), /Were not our hearts burning within us.*Luke 24:32/s);
    assert(await page.locator('.fire-brand span, #fire-title, .fire-footer > span').evaluateAll(elements => elements.every(element => {
        const style = getComputedStyle(element);
        return style.fontFamily.startsWith('Georgia') && style.fontStyle === 'italic' && style.fontWeight === '400';
    })), 'Selected Georgia italic 400 branding is consistent without replacing the icon');
    await selectBook('James');
    await closeFilters();
    await openFilters();
    assert.equal(await selectedBook(), 'James', 'Closing/reopening preserves the selection');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    await closeFilters();
    const firstCard = cards.first();
    const dimensions = await firstCard.boundingBox();
    assert(dimensions.height <= 350, 'Full tile keeps a bounded responsive layout: ' + dimensions.height);
    const coverBox = await firstCard.locator('.song-cover').boundingBox();
    assert(Math.abs(coverBox.width - dimensions.width + 2) < 1 && Math.abs(coverBox.height - dimensions.height + 2) < 1, 'Animated sleeve covers the entire tile, not an internal strip');
    const artBox = await firstCard.locator('.song-artwork').boundingBox();
    assert(Math.abs(artBox.width - coverBox.width) < 1 && Math.abs(artBox.height - coverBox.height) < 1, 'Actual artwork fills the moving sleeve on desktop and mobile');
    for (const target of await firstCard.locator('button:visible, summary, h3 a').all()) {
        assert((await target.boundingBox()).height >= 44, 'Compact controls retain touch targets');
    }
    const details = firstCard.locator('.song-details');
    const notes = firstCard.locator('.song-back');
    const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    const toggle = async () => {
        if (touch) await details.locator('summary').tap();
        else await details.locator('summary').click();
    };
    const initialHeight = dimensions.height;
    if (!touch) {
        await firstCard.hover({position: {x: 5, y: 5}});
        assert(await details.evaluate(d => d.open), 'Full-tile corner hover opens liner notes');
        await page.waitForFunction(() => {
            const front = document.querySelector('.song-front');
            return Math.abs(new DOMMatrixReadOnly(getComputedStyle(front).transform).m41 - front.clientWidth) < 1;
        });
        assert.equal(await firstCard.locator('.song-waves i').count(), 12, 'Decorative soundwave field replaces the record');
        await firstCard.locator('h3').hover();
        assert(await details.evaluate(d => d.open), 'Title is part of the same tile interaction area');
        await page.locator('#playback-gap').hover();
        assert(!await details.evaluate(d => d.open), 'Leaving the whole tile closes an unpinned reveal');
    }
    await firstCard.locator('h3 a').focus();
    assert(await details.evaluate(d => d.open), 'Title link focus reveals the full tile without covering the link');
    await page.keyboard.press('Escape');
    await details.locator('summary').focus();
    assert(await details.evaluate(d => d.open), 'Keyboard focus opens liner notes');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    assert(await details.evaluate(d => d.open), 'Keyboard disclosure reveals metadata');
    assert.equal((await firstCard.boundingBox()).height, initialHeight, 'Disclosure preserves compact dimensions');
    await page.keyboard.press('Escape');
    assert(!await details.evaluate(d => d.open));
    await toggle();
    assert(await details.evaluate(d => d.open), 'Touch/click disclosure pins open');
    await toggle();
    assert(!await details.evaluate(d => d.open));
    await toggle();
    if (touch) await page.locator('#playback-gap').tap();
    else await page.locator('#playback-gap').click();
    assert(!await details.evaluate(d => d.open), 'Outside pointer/touch closes the sleeve');
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    await notes.focus();
    assert(await notes.evaluate(element => getComputedStyle(element).outlineStyle !== 'none'), 'Liner notes have visible keyboard focus');
    const originalNotes = await notes.innerHTML();
    await notes.evaluate(element => {
        const longNote = document.createElement('p');
        longNote.textContent = element.textContent.repeat(6);
        element.append(longNote);
    });
    assert(await notes.evaluate(element => element.scrollHeight > element.clientHeight), 'Long metadata remains in scrollable liner notes');
    await page.keyboard.press('Control+End');
    await page.waitForFunction(() => document.querySelector('.song-back').scrollTop > 0);
    assert(await notes.evaluate(element => element.scrollWidth <= element.clientWidth), 'Liner notes wrap without horizontal overflow');
    await page.keyboard.press('Escape');
    assert(!await details.evaluate(d => d.open));
    assert(await details.locator('summary').evaluate(element => element === document.activeElement), 'Escape returns metadata focus to Details');
    await notes.evaluate((element, html) => { element.innerHTML = html; }, originalNotes);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert(await details.evaluate(d => d.open));
    assert(await firstCard.evaluate(card => card.getAnimations({subtree: true}).length === 0), 'Reduced-motion disclosure never animates');
    assert(await firstCard.locator('.song-front, .song-waves i').evaluateAll(elements =>
        elements.every(element => getComputedStyle(element).transform === 'none')), 'Reduced-motion reveal has no transforms');
    await page.keyboard.press('Escape');
    await page.emulateMedia({reducedMotion: 'no-preference'});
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
    const close = firstCard.getByRole('button', {name: /^Close player/});
    const retry = firstCard.getByRole('button', {name: /^Retry player/});
    for (const control of [close, retry]) {
        assert(await control.isVisible(), 'Compact player action is available');
        const bounds = await control.boundingBox();
        assert.equal(bounds.width, 44, 'Player action stays compact instead of spanning the card');
        assert.equal(bounds.height, 44, 'Compact player action retains its touch target');
        assert.equal(await control.locator('svg[aria-hidden="true"]').count(), 1, 'Player action uses a decorative icon');
        assert.equal(await control.evaluate(element => {
            const copy = element.cloneNode(true);
            copy.querySelector('.sr-only').remove();
            return copy.textContent.trim();
        }), '', 'Player action has no text outside its screen-reader label');
        assert(await control.locator('.sr-only').evaluate(element =>
            getComputedStyle(element).clipPath === 'inset(50%)'), 'Accessible label is visually clipped');
        await control.focus();
        assert(await control.evaluate(element => getComputedStyle(element).outlineStyle !== 'none'), 'Player action has visible keyboard focus');
    }
    const titleBounds = await firstCard.locator('h3').boundingBox();
    const closeBounds = await close.boundingBox();
    assert.equal(closeBounds.y, titleBounds.y, 'Close shares the compact title rail');
    const originalFrame = await frame.elementHandle();
    await selectBook('1 Corinthians');
    assert(await frame.evaluate((element, original) => element === original, originalFrame), 'Matching book preserves mounted player identity');
    assert(await frame.isVisible(), 'Matching book leaves player usable');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    assert(await frame.evaluate((element, original) => element === original, originalFrame), 'Reset preserves a still-visible player');
    assert.equal(requests.length, 1, 'Book selection/reset never reloads a surviving player');
    await closeFilters();
    const railLayout = () => firstCard.locator('h3, .close-player, iframe').evaluateAll(elements => elements.map(element => {
        const rect = element.getBoundingClientRect();
        return {x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height};
    }));
    const originalRailLayout = await railLayout();
    async function stableFrame() {
        assert(await frame.evaluate((element, original) => element === original, originalFrame), 'Sleeve never recreates the real iframe element');
        assert(await frame.isVisible(), 'Player remains visible outside the sleeve');
        assert.equal(await frame.getAttribute('src'), 'https://suno.com/embed/' + data.songs[0].id);
        assert.equal(requests.length, 1, 'Reveal never navigates/reloads the provider');
        assert.deepEqual(await railLayout(), originalRailLayout, 'Title, control rail and iframe positions remain stable');
    }
    await toggle();
    await stableFrame();
    await toggle();
    await stableFrame();
    if (!touch) {
        await firstCard.hover({position: {x: 5, y: 5}});
        await stableFrame();
        await firstCard.locator('h3').hover();
        await stableFrame();
    }
    await details.locator('summary').focus();
    await stableFrame();
    await page.keyboard.press('Escape');
    await stableFrame();
    await page.emulateMedia({reducedMotion: 'reduce'});
    await toggle();
    await stableFrame();
    await page.locator('#playback-gap').click();
    await stableFrame();
    await page.emulateMedia({reducedMotion: 'no-preference'});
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
    await openFilters();
    await query.fill('James');
    assert.equal(await page.locator('iframe').count(), 0, 'Filtering a playing card removes its player');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    await closeFilters();
    assert(await cards.first().getByRole('button', {name: /^Play\b/}).isVisible());
    assert.equal(requests.length, 2, 'Exactly one provider navigation per Play; metadata makes no requests');
    await cards.first().getByRole('button', {name: /^Play\b/}).click();
    await page.frameLocator('.song-card iframe').getByRole('button', {name: 'Provider control fixture'}).waitFor();
    await selectBook('James');
    assert.equal(await page.locator('iframe').count(), 0, 'Book filtering a playing card out removes its player');
    await page.getByRole('button', {name: 'Clear filters', exact: true}).click();
    await closeFilters();
    assert(await cards.first().getByRole('button', {name: /^Play\b/}).isVisible());
    assert.equal(requests.length, 3, 'Book filtering and reset do not silently reopen a player');
    await page.unroute('https://suno.com/**');
    if (size.width !== 1440) return;
    await page.route('https://suno.com/**', route => route.abort());
    await load.click();
    if (process.env.FIRE_LIVE_SUNO !== '1') {
        await page.clock.install();
        await page.clock.fastForward(16000);
    } else {
        await firstCard.getByRole('button', {name: /^Retry player/}).waitFor({timeout: 20000});
    }
    assert.match(await firstCard.locator('.player-status').innerText(), /blank or cannot play|cannot be observed|could not load/);
    assert(!/Playing|Now playing/.test(await firstCard.locator('.player-status').innerText()), 'A failed navigation load is never playback');
    assert(await firstCard.getByRole('button', {name: /^Retry player/}).isVisible());
    await firstCard.getByRole('button', {name: /^Retry player/}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await frame.count(), 1);
    await firstCard.getByRole('button', {name: /^Close player/}).click();
    if (process.env.FIRE_LIVE_SUNO !== '1') await page.clock.resume();
    await page.unroute('https://suno.com/**');

    // Mutate one actual record's metadata to exercise the editable unknown path.
    await page.route(base + '/word-made-fire/', async route => {
        const response = await route.fetch();
        const html = (await response.text()).replace(/data-styles="[^"]*"/, 'data-styles="[]"')
            .replace(/data-references="[^"]*"/, 'data-references="[]"');
        await route.fulfill({response, body: html});
    });
    await page.goto(base + '/word-made-fire/');
    await openFilters();
    await page.getByLabel('Style', {exact: true}).selectOption('__unknown');
    assert.equal(await page.locator('.song-card:visible').count(), 1);
    await selectBook('1 Corinthians');
    assert.equal(await page.locator('.song-card:visible').count(), 0, 'Unknown references do not match a specific book');
    await selectBook('All books');
    assert.equal(await page.locator('.song-card:visible').count(), 1, 'All retains unknown references and other filters');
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
        const liveFrame = first.locator('iframe');
        const originalLiveFrame = await liveFrame.elementHandle();
        const embeddedFrame = page.frames().find(frame => frame.url().startsWith('https://suno.com/embed/'));
        let reloads = 0;
        page.on('framenavigated', frame => { if (frame === embeddedFrame) reloads++; });
        for (const motion of ['no-preference', 'reduce']) {
            await page.emulateMedia({reducedMotion: motion});
            await first.hover({position: {x: 5, y: 5}});
            await first.locator('.song-details summary').focus();
            await page.keyboard.press('Enter');
            await page.keyboard.press('Escape');
            assert(await liveFrame.evaluate((element, original) => element === original, originalLiveFrame));
            assert(await liveFrame.isVisible());
            assert(await audio.evaluate(a => a.paused && a.currentTime === 0), 'Real iframe reveal does not start media');
        }
        assert.equal(reloads, 0, 'Real Suno iframe never navigates on reveal');
        fs.writeFileSync(path.join(output, 'fire-live-sleeve-stability.json'), JSON.stringify({
            url: embeddedFrame.url(), iframeIdentityPreserved: true, visible: true, reloads,
            autoplay: false, motions: ['no-preference', 'reduce']
        }, null, 2));
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await player.locator('button').first().click();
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
