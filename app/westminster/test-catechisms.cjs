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
      // Both pagers carry the same labels and destinations, and the first/last pages omit the missing link.
      const range = (first) => `${first}–${Math.min(first + 9, count)}`;
      const file = (first) => (first === 1 ? './' : `${first}.html`);
      const assertPagers = async (first) => {
        const expected = [];
        if (first > 1) expected.push([`← Questions ${range(first - 10)}`, file(first - 10)]);
        if (first + 10 <= count) expected.push([`Questions ${range(first + 10)} →`, file(first + 10)]);
        for (const where of ['top', 'bottom']) {
          const nav = page.getByRole('navigation', { name: `Question pages, ${where}`, exact: true });
          assert.equal(await nav.count(), 1);
          const links = await nav
            .getByRole('link')
            .evaluateAll((all) => all.map((a) => [a.textContent.replace(/\s+/g, ' ').trim(), a.getAttribute('href')]));
          assert.deepEqual(links, expected, `${route} ${where} pager on page ${first}`);
          for (const [name] of expected) assert.equal(await nav.getByRole('link', { name, exact: true }).count(), 1);
        }
        const top = await page.locator('.page-toolbar .question-pager').boundingBox();
        const toolbar = await page.locator('.page-toolbar').boundingBox();
        assert(top.y >= toolbar.y && top.y + top.height <= toolbar.y + toolbar.height, 'Top pager sits in L2');
      };
      // A page change opens the new page at its top without focusing, highlighting or scrolling to a question.
      const assertPageTop = async (url) => {
        assert.equal(page.url(), url);
        assert.deepEqual(
          await page.evaluate(() => ({
            focus: document.activeElement === document.body,
            target: Boolean(document.querySelector(':target, article:focus')),
            y: scrollY,
          })),
          { focus: true, target: false, y: 0 },
        );
      };
      await assertPagers(1);
      const browse = page.locator('.question-index summary');
      const rangeLink = page.getByRole('link', { name: '1–10', exact: true });
      const topPager = page.getByRole('navigation', { name: 'Question pages, top' });
      const bottomPager = page.getByRole('navigation', { name: 'Question pages, bottom' });
      assert.equal(await rangeLink.isVisible(), false);
      await browse.focus();
      await browse.press('Enter');
      assert(await rangeLink.isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await browse.press('Enter');
      await topPager.getByRole('link', { name: 'Questions 11–20 →' }).focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(base + '/' + route + '/11.html');
      await assertPageTop(base + '/' + route + '/11.html');
      assert.equal(await page.locator('section#reading article').count(), 10);
      await assertPagers(11);
      await bottomPager.getByRole('link', { name: '← Questions 1–10' }).click();
      await assertPageTop(base + '/' + route + '/');
      await page.goto(base + '/' + route + '/21.html');
      await assertPagers(21);
      await bottomPager.getByRole('link', { name: 'Questions 31–40 →' }).click();
      await assertPageTop(base + '/' + route + '/31.html');
      await browse.press('Enter');
      await page.getByRole('link', { name: 'What duty God requires of man', exact: true }).click();
      const duty = route === 'wsc' ? 39 : 91;
      assert.equal(
        page.url(),
        base + '/' + route + '/' + start(duty) + '.html' + (start(duty) === duty ? '' : '#duty'),
      );
      assert.equal(await page.locator('#duty + article').getAttribute('id'), 'q-' + duty);
      assert(await page.evaluate(() => document.activeElement === document.body));
      if (!(await page.locator('.question-index').evaluate((details) => details.open))) await browse.press('Enter');
      await rangeLink.click();
      await assertPageTop(base + '/' + route + '/');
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
      await assertPagers(last);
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

    // With JavaScript, a page change politely announces the new range and leaves focus at the page top.
    await jumpPage.setViewportSize({ width: 1440, height: 900 });
    for (const [route, count] of [
      ['wsc', 107],
      ['wlc', 196],
    ]) {
      await jumpPage.goto(base + '/' + route + '/11.html');
      const status = jumpPage.locator('[data-page-status]');
      assert.equal(await status.getAttribute('role'), 'status');
      assert.equal(await status.textContent(), '');
      await jumpPage
        .getByRole('navigation', { name: 'Question pages, top' })
        .getByRole('link', { name: 'Questions 21–30 →' })
        .click();
      await jumpPage.waitForURL(base + '/' + route + '/21.html');
      await jumpPage.waitForFunction(
        (text) => document.querySelector('[data-page-status]').textContent === text,
        `Questions 21–30 of ${count}`,
      );
      assert.deepEqual(
        await jumpPage.evaluate(() => [document.activeElement === document.body, location.hash, scrollY]),
        [true, '', 0],
      );
    }

    const sectionPage = await browser.newPage();
    await sectionPage.goto(base + '/wlc/');
    const pageName = sectionPage.locator('.page-name');
    await pageName.waitFor({ state: 'visible' });
    await sectionPage.waitForFunction(() => document.querySelector('.page-name').textContent === 'Introduction');
    await sectionPage.locator('.question-index summary').click();
    await sectionPage.getByRole('link', { name: 'What man is to believe concerning God', exact: true }).click();
    await sectionPage.waitForFunction(
      () => document.querySelector('.page-name').textContent === 'What man is to believe concerning God',
    );
    assert.match(await sectionPage.title(), /^What man is to believe concerning God · Westminster Larger Catechism/);
    const questionIndex = sectionPage.locator('.question-index');
    if (!(await questionIndex.evaluate((details) => details.open))) await questionIndex.locator('summary').click();
    await sectionPage.getByRole('link', { name: 'What duty God requires of man', exact: true }).click();
    await sectionPage.waitForURL(base + '/wlc/91.html');
    await sectionPage.waitForFunction(
      () => document.querySelector('.page-name').textContent === 'What duty God requires of man',
    );
    await questionIndex.locator('summary').click();
    await sectionPage.getByRole('link', { name: '101–110', exact: true }).click();
    await sectionPage.waitForURL(base + '/wlc/101.html');
    await sectionPage.waitForFunction(
      () => document.querySelector('.page-name').textContent === 'What duty God requires of man',
    );
    await sectionPage.close();
  });
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
