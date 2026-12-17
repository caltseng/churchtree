const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const { esc } = require('../shared/html-escape.js');

const repo = path.resolve(__dirname, '../..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const books = [
  ['wsc', 'Westminster Shorter Catechism'],
  ['wlc', 'Westminster Larger Catechism'],
];

async function run() {
  return browserTest(root, async ({ browser, base }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });

    for (const [route, title] of books) {
      const source = JSON.parse(
        fs.readFileSync(path.join(repo, 'history/westminster', route, 'questions.json'), 'utf8'),
      );
      const count = source.length;
      const start = (number) => Math.floor((number - 1) / 10) * 10 + 1;
      for (const { number, question, answer } of source) {
        const file = (n) => path.join(root, route, n === 1 ? 'index.html' : `${n}.html`);
        const html = fs.readFileSync(file(start(number)), 'utf8');
        assert(html.includes(`<h3><a href="#q-${number}">Q. ${number}.</a> ${esc(question)}</h3>`));
        assert(html.includes(`<p class="reading-prose"><b>A.</b> ${esc(answer)}</p>`));
        assert.equal((html.match(/<article /g) || []).length, Math.min(10, count - start(number) + 1));
        if (number !== start(number)) {
          const stub = fs.readFileSync(file(number), 'utf8');
          const target = `${start(number) === 1 ? './' : `${start(number)}.html`}#q-${number}`;
          assert(stub.includes(`<meta http-equiv="refresh" content="0; url=${target}">`));
        }
      }
      await page.goto(base + '/');
      await page.locator('.home-fallback a[href="westminster-standards/"]').click();
      assert.equal(page.url(), base + '/westminster-standards/');
      await page.locator('.tool-card[data-id="' + route + '"]').click();
      assert.equal(page.url(), base + '/' + route + '/');
      assert.equal(await page.locator('h1').textContent(), title);
      const actual = await page.locator('article').evaluateAll((articles) =>
        articles.map((article) => ({
          id: article.id,
          question: article.querySelector('h3').textContent,
          answer: article.querySelector('p').textContent,
          permalink: article.querySelector('h3 a').getAttribute('href'),
        })),
      );
      assert.deepEqual(
        actual,
        source.slice(0, 10).map(({ question, answer }, index) => ({
          id: 'q-' + (index + 1),
          question: 'Q. ' + (index + 1) + '. ' + question,
          answer: 'A. ' + answer,
          permalink: '#q-' + (index + 1),
        })),
      );
      assert.deepEqual(await page.locator('#reading h2').allTextContents(), [
        'Introduction',
        'What man is to believe concerning God',
      ]);
      assert.equal(await page.locator('.question-index [aria-current="page"]').textContent(), '1–10');
      assert(await page.locator('.main-branch-symbol').evaluate((img) => img.complete && img.naturalWidth > 0));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const browse = page.locator('.question-index summary');
      const rangeLink = page.getByRole('link', { name: '1–10', exact: true });
      // Chromium focuses the linked question once the new page's stylesheets load. Wait for it so
      // that focus cannot move between a keyboard check focusing the summary and pressing Enter.
      const questionFocused = () => page.locator(':target:focus').waitFor();
      assert.equal(await rangeLink.isVisible(), false);
      await browse.focus();
      await browse.press('Enter');
      assert(await rangeLink.isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole('link', { name: 'Questions 11–20 →' }).click();
      assert.equal(page.url(), base + '/' + route + '/11.html#q-11');
      assert.equal(await page.locator('section#reading article').count(), 10);
      await questionFocused();
      await browse.press('Enter');
      await page.getByRole('link', { name: 'What duty God requires of man', exact: true }).click();
      const duty = route === 'wsc' ? 39 : 91;
      assert.equal(page.url(), base + '/' + route + '/' + start(duty) + '.html#q-' + duty);
      assert.equal(await page.locator('#duty + article').getAttribute('id'), 'q-' + duty);
      await questionFocused();
      await browse.press('Enter');
      await rangeLink.click();
      assert.equal(new URL(page.url()).hash, '#q-1');
      const last = start(count);
      await page.goto(base + '/' + route + '/' + count + '.html#q-' + count);
      await page.waitForURL(base + '/' + route + '/' + last + '.html#q-' + count);
      await page.reload();
      assert.equal(await page.locator(':target').getAttribute('id'), 'q-' + count);
      await page.waitForFunction(() => {
        const heading = document.querySelector(':target h3');
        if (!heading) return false;
        const { top, bottom } = heading.getBoundingClientRect();
        return bottom > 0 && top < innerHeight;
      });
      const other = books.find(([candidate]) => candidate !== route);
      // The toolbar's document switcher names each document by its full title and its abbreviation.
      const switcher = page.getByRole('navigation', { name: 'Westminster Standards' });
      await switcher.getByRole('link', { name: new RegExp('^' + other[1]) }).click();
      assert.equal(page.url(), base + '/' + other[0] + '/');
      await switcher.getByRole('link', { name: /^Westminster Confession of Faith/ }).click();
      assert.equal(page.url(), base + '/wcf/');
      await switcher.getByRole('link', { name: new RegExp('^' + title) }).click();
      assert.equal(page.url(), base + '/' + route + '/');
      console.log(title + ' routes, text, anchors and navigation pass with JavaScript disabled.');
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + '/wlc/109.html#q-109');
    await page.waitForURL(base + '/wlc/101.html#q-109');
    assert(await page.locator('#q-109').isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    const jumpPage = await browser.newPage({ viewport: { width: 320, height: 640 } });
    for (const width of [320, 1170]) {
      await jumpPage.setViewportSize({ width, height: 640 });
      await jumpPage.goto(base + '/wsc/');
      const jump = jumpPage.getByLabel('Question', { exact: true });
      await jump.waitFor({ state: 'visible' });
      const form = await jumpPage.locator('[data-reader-jump]').boundingBox();
      const ranges = await jumpPage.locator('.question-index').boundingBox();
      assert(ranges.y + ranges.height - form.y <= 100, `Collapsed navigation exceeds 100px at ${width}px`);
      await jump.fill('42');
      await jump.press('Enter');
      await jumpPage.waitForURL('**/wsc/41.html#q-42');
      assert.equal(await jumpPage.locator(':target').getAttribute('id'), 'q-42');
    }
  });
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
