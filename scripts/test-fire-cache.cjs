const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const browserTest = require('./browser-test.cjs');
const catalog = require('../word-made-fire/catalog.js');
const data = require('../word-made-fire/data.cjs');
const repo = path.resolve(__dirname, '..');
const root = process.env.CHURCHTREE_TEST_ROOT ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT) : path.join(repo, 'dist');

module.exports = async function testFireCache() {
    const html = fs.readFileSync(path.join(root, 'word-made-fire/index.html'), 'utf8');
    const assets = new Map(['books.js', 'catalog.js', 'controller.js', 'style.css'].map(file => {
        const content = fs.readFileSync(path.join(root, 'word-made-fire', file), 'utf8');
        const version = createHash('sha256').update(Buffer.from(content)).digest('hex');
        assert(html.includes(`"${file}?v=${version}"`), file + ' URL matches the published bytes');
        assert(!html.includes(`"${file}"`), file + ' is never referenced unversioned');
        return [file, content];
    }));
    // Reproduce the pre-66-book executable behavior without depending on Git history
    // (CI uses shallow checkouts). The legacy stylesheet marks its cached response.
    const legacy = new Map(assets);
    legacy.set('catalog.js', assets.get('catalog.js') + `
const legacyMatches = FireCatalog.matches;
FireCatalog.matches = (song, query, style) => legacyMatches(song, query, style);
delete FireCatalog.bookCounts;
`);
    legacy.set('controller.js', assets.get('controller.js')
        .replace("const book = document.querySelector('#book-filter');", '')
        .replace(", style.value, book.querySelector(':checked').value)", ', style.value)')
        .replace("    book.querySelector('[value=\"\"]').checked = true;\n", ''));
    legacy.set('style.css', assets.get('style.css') + '\nbody { --legacy-cache: cached; }\n');
    const oldHtml = html.replace(/\?v=[a-f0-9]{64}/g, '');
    await browserTest(root, async ({browser, server, base}) => {
        const serve = server.listeners('request')[0];
        const requests = [];
        let old = true;
        server.removeAllListeners('request');
        server.on('request', (request, response) => {
            const url = new URL(request.url, base);
            if (url.pathname === '/word-made-fire/') {
                response.writeHead(200, {'Content-Type': 'text/html', 'Cache-Control': 'no-store'});
                response.end(old ? oldHtml : html);
                return;
            }
            const file = url.pathname.replace('/word-made-fire/', '');
            if (assets.has(file)) {
                requests.push(file + url.search);
                response.setHeader('Cache-Control', 'public, max-age=600');
                if (old) {
                    response.writeHead(200, {'Content-Type': file.endsWith('.css') ? 'text/css' : 'application/javascript'});
                    response.end(legacy.get(file));
                    return;
                }
            }
            serve(request, response);
        });
        const context = await browser.newContext();
        try {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(base + '/word-made-fire/');
            await page.getByRole('button', {name: 'Filters', exact: true}).click();
            const book = page.getByRole('radiogroup', {name: 'Book of the Bible', exact: true});
            const selectBook = name => book.getByRole('radio', {name, exact: true}).locator('..').click();
            const style = page.getByLabel('Style', {exact: true});
            const clear = page.getByRole('button', {name: 'Clear filters', exact: true});
            const visible = page.locator('.song-card:visible');
            await selectBook('James');
            assert.equal(await visible.count(), 13, 'Legacy cache reproduces ignored book selection');
            await style.selectOption('EDM');
            assert.equal(await visible.count(), 1, 'Legacy style-only filtering reproduces the live mismatch');
            assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--legacy-cache').trim()), 'cached');
            assert.deepEqual(requests.sort(), [...assets.keys()].sort());
            old = false;
            // Prove the unversioned responses are still cached after the deployment switches.
            assert.deepEqual(await page.evaluate(async () => Promise.all(
                ['books.js', 'catalog.js', 'controller.js', 'style.css'].map(async file =>
                    (await fetch(file, {cache: 'force-cache'})).text())
            )), [...legacy.values()]);
            assert.equal(requests.length, assets.size, 'Warming and probing use the real HTTP cache, not route interception');
            await page.goto(base + '/word-made-fire/');
            await page.getByRole('button', {name: 'Filters', exact: true}).click();
            assert.deepEqual(requests.filter(url => url.includes('?')).sort(), [...assets].map(([file, content]) =>
                file + '?v=' + createHash('sha256').update(content).digest('hex')).sort());
            assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--legacy-cache').trim()), '');
            assert.deepEqual(await book.locator('.book-group').evaluateAll(groups => groups.map(group => ({
                label: group.getAttribute('aria-label'), books: [...group.querySelectorAll('input')].map(input => ({
                    book: input.value, label: input.getAttribute('aria-label'), disabled: input.disabled,
                    count: input.parentElement.querySelector('.book-count .sr-only').textContent
                }))
            }))), catalog.bookCounts(data.songs).map(group => ({
                label: group.label, books: group.books.map(({book, count}) => ({
                    book, label: book, disabled: count === 0,
                    count: count ? count + (count === 1 ? ' song' : ' songs') : 'no songs'
                }))
            })), 'All 66 canonical choices and whole-catalog counts survive an older cache');
            const empty = book.getByRole('radio', {name: 'Genesis', exact: true});
            assert(await empty.isDisabled());
            await empty.locator('..').scrollIntoViewIfNeeded();
            const bounds = await empty.locator('..').boundingBox();
            await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
            assert.equal(await book.locator('input:checked').inputValue(), '');
            for (const [name, count] of [['James', 3], ['Ezekiel', 4], ['Joshua', 1]]) {
                await selectBook(name);
                assert.equal(await visible.count(), count);
                assert.equal(await page.locator('#song-count').innerText(), `${count} of 13 songs`);
            }
            await selectBook('James');
            await page.getByLabel('Bible reference', {exact: true}).fill('Jas. 1:3');
            await style.selectOption('electronic rock');
            assert.equal(await visible.count(), 1);
            await selectBook('Ezekiel');
            assert.equal(await visible.count(), 0);
            await selectBook('James');
            await style.selectOption('dubstep');
            assert.equal(await visible.count(), 0);
            await clear.click();
            assert.equal(await visible.count(), 13);
            assert.equal(await page.locator('#song-count').innerText(), '13 of 13 songs');
            assert.equal(await book.locator('input:checked').inputValue(), '');
            assert.equal(await style.inputValue(), '');
            assert.equal(await page.getByLabel('Bible reference', {exact: true}).inputValue(), '');
            assert.equal(await page.locator('footer .niv-note').count(), 1);
            assert.deepEqual(errors, []);
        } finally {
            await context.close();
        }
    });
};
if (require.main === module) module.exports().catch(error => { console.error(error); process.exitCode = 1; });
