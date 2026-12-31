const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const buildGraphiti = require('../scripts/build-graphiti.cjs');
const { openCatalogue, timelineNode } = require('../scripts/browser-state.cjs');
const { graphitiDirectory } = buildGraphiti;

const app = path.resolve(__dirname, '..');
const origin = 'http://synthetic.test';
const url = `${origin}/fixture/`;
const asset = `/${graphitiDirectory}/`;
const view = (page, name) => page.locator(`#${name}-view`);
const reading = `<section id="reading-panel" hidden>
  <nav id="chapters"></nav><h2 id="chapter-title" tabindex="-1"></h2><p id="chapter-summary"></p>
  <button id="previous-chapter"></button><button id="next-chapter"></button>
  <p id="episode-empty"></p><div id="episodes"></div><aside id="reading-detail">
  <div id="reading-selection"></div><button id="back-to-episodes"></button></aside></section>`;
const data = {
  lanes: [{ id: 'fixture', label: 'Fixture lane' }],
  events: [
    {
      id: 'episode',
      title: 'Synthetic episode',
      date: { kind: 'point', start: '1600', end: '1600', basis: 'Synthetic date' },
      lane_id: 'fixture',
      aliases: [],
    },
    {
      id: 'later',
      title: 'Synthetic later episode',
      date: { kind: 'point', start: '1900', end: '1900', basis: 'Synthetic date' },
      lane_id: 'fixture',
      aliases: [],
    },
    {
      id: 'newer',
      title: 'Synthetic newer episode',
      date: { kind: 'point', start: '2000', end: '2000', basis: 'Synthetic date' },
      lane_id: 'fixture',
      aliases: [],
    },
  ],
  reading: {
    chapters: [
      { id: 'example', title: 'Synthetic era', feature: 'episode', events: ['episode'] },
      { id: 'modern', title: 'Synthetic later era', feature: 'later', events: ['later', 'newer'] },
    ],
  },
};

async function run() {
  const bundles = await fs.mkdtemp(path.join(os.tmpdir(), 'country-chart-'));
  let browser;
  try {
    await buildGraphiti(bundles);
    const template = await fs.readFile(path.join(app, 'templates', 'country-history.html'), 'utf8');
    const html = template
      .replaceAll('{{graphitiDirectory}}', graphitiDirectory)
      .replace('{{head}}', '<meta charset="utf-8">')
      .replace('{{header}}', '<a class="skip-link" href="#record-list">Skip to text</a>')
      .replace('{{readingPanel}}', reading)
      .replace(
        '<!--RECORDS-->',
        data.events
          .map(
            ({ id, title }) =>
              `<article id="${id}" tabindex="-1"><h3><a href="#${id}">${title}</a></h3>
              <p>Synthetic detail for ${id}.</p><details class="record-evidence"><summary>Evidence</summary>
              <ol class="sources"><li id="${id}-source">Synthetic evidence for ${id}.</li></ol></details></article>`,
          )
          .join(''),
      )
      .replaceAll(/\{\{\w+\}\}/g, 'Fixture');
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch(channel === 'chromium' ? {} : { channel });

    async function fixture(intercept, viewport = { width: 1440, height: 900 }, hasTouch = false) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width === 1227 ? 1.5 : 1, hasTouch });
      const requests = [];
      await page.route('**/*', async (route) => {
        const request = new URL(route.request().url());
        const name = request.pathname;
        if (request.origin !== origin) return route.abort();
        if (name.startsWith(asset)) requests.push(name.slice(asset.length));
        if (await intercept?.(route, name)) return;
        if (name === '/fixture/') return route.fulfill({ contentType: 'text/html', body: html });
        if (name === '/fixture/public-data.js')
          return route.fulfill({
            contentType: 'text/javascript',
            body: `window.COUNTRY_HISTORY_DATA = ${JSON.stringify(data)}`,
          });
        if (/^\/(?:shared|country-history)\/[\w./-]+\.(?:js|css)$/.test(name))
          return route.fulfill({ path: path.join(name.startsWith(asset) ? bundles : app, name.slice(1)) });
        return route.abort();
      });
      return { page, requests };
    }

    for (const mode of ['text', 'era']) {
      const { page, requests } = await fixture();
      await page.goto(`${url}?view=${mode}#episode`, { waitUntil: 'networkidle' });
      assert.equal(await page.locator('body').getAttribute('data-view'), mode);
      assert(await page.getByRole('heading', { name: 'Synthetic episode' }).isVisible());
      assert.deepEqual(requests, [], `Cold ${mode} requested chart assets: ${requests.length}`);
      console.log(`Cold ${mode}: ${requests.length} Graphiti requests`);
      await page.close();
    }

    async function selection(page, selector) {
      const article = page.locator(selector);
      await article.waitFor({ state: 'visible' });
      await article.getByText('Evidence', { exact: true }).click();
      const evidence = article.locator('.sources li');
      assert(await evidence.isVisible());
      return {
        title: await article.locator('h3').innerText(),
        detail: await article.locator('p').allTextContents(),
        evidence: await evidence.innerText(),
        hash: new URL(page.url()).hash,
      };
    }

    async function observeHistory(page) {
      return page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const details = [
          ...document.querySelectorAll('#selection article, #dialog-content article, #text-selection article'),
        ];
        const chart = document.querySelector('#graph .gt-viewport');
        return {
          view: document.body.dataset.view,
          from: document.querySelector('#year-from').value,
          notice: document.querySelector('#load-status').textContent,
          records: [...document.querySelectorAll('#record-list > article')]
            .filter((article) => article.checkVisibility())
            .map((article) => article.id),
          detail: details.map((article) => ({
            title: article.querySelector('h3').textContent,
            filterNotice: article.querySelector('[data-filter-notice]')?.textContent ?? null,
            evidence: article.querySelector('.sources li').textContent,
          })),
          dialog: document.querySelector('#record-dialog').open,
          chart: chart && { orientation: chart.dataset.orientation, domain: window.timelineDomain() },
          focus:
            document.activeElement === chart ? 'chart' : document.activeElement.id || document.activeElement.tagName,
        };
      });
    }

    const traversals = [];
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1227, height: 870 },
      { width: 390, height: 844 },
    ]) {
      for (const mode of ['timeline', 'text']) {
        const { page: live } = await fixture(observeTimeline, viewport, viewport.width < 1100);
        const { page: fresh } = await fixture(observeTimeline, viewport, viewport.width < 1100);
        const base = `${url}?view=${mode}&from=${mode === 'text' ? 1800 : 1500}`;
        const ready = (page) =>
          mode === 'timeline' ? page.locator('#graph .gt-viewport').waitFor() : Promise.resolve();
        await live.goto(base);
        await ready(live);
        await live.evaluate(() => (location.hash = 'nope'));
        await live.evaluate(() => (location.hash = 'episode'));

        for (const [step, hash] of [
          ['back-unknown', '#nope'],
          ['back-empty', ''],
          ['forward-unknown', '#nope'],
          ['forward-known', '#episode'],
        ]) {
          await (step.startsWith('back') ? live.goBack() : live.goForward());
          assert.equal(new URL(live.url()).hash, hash);
          const context = `${mode}-${viewport.width}-${step}`;
          const actual = await observeHistory(live);
          if (process.env.COUNTRY_HISTORY_SCREENSHOTS && step.startsWith('back'))
            await live.screenshot({ path: path.join(process.env.COUNTRY_HISTORY_SCREENSHOTS, `${context}.png`) });
          await fresh.goto('about:blank');
          await fresh.goto(live.url());
          await ready(fresh);
          const expected = await observeHistory(fresh);
          traversals.push({ context, actual, expected, hash });
        }
        await live.close();
        await fresh.close();
      }
    }
    for (const { context, actual, expected, hash } of traversals) {
      const { focus, ...state } = actual;
      delete expected.focus;
      assert.deepEqual(state, expected, context);
      if (hash === '#episode') {
        assert.equal(focus, context === 'timeline-390-forward-known' ? 'back-to-timeline' : 'H3', context);
        assert.equal(state.detail[0].evidence, 'Synthetic evidence for episode.');
        assert.equal(Boolean(state.detail[0].filterNotice), state.view === 'text');
      } else if (context.endsWith('back-unknown')) {
        assert.equal(
          focus,
          state.view === 'timeline' ? 'chart' : 'record-list',
          `${context}: focus after detail closes`,
        );
      }
    }
    console.log('Timeline and filtered Text: Back twice and Forward twice matched fresh URLs');

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1227, height: 870 },
      { width: 390, height: 844 },
    ]) {
      const { page: live } = await fixture(undefined, viewport);
      const { page: fresh } = await fixture(undefined, viewport);
      await live.goto(`${url}?view=text`);
      await live.locator('#later h3 a').click();
      await view(live, 'era').click();
      await fresh.goto(live.url());
      const later = await selection(live, '#reading-selection article');
      if (process.env.COUNTRY_SELECTION_SCREENSHOTS)
        await live.screenshot({
          path: path.join(process.env.COUNTRY_SELECTION_SCREENSHOTS, `later-${viewport.width}.png`),
        });
      assert.deepEqual(later, await selection(fresh, '#reading-selection article'));
      assert.equal(later.title, 'Synthetic later episode');
      assert.equal(later.hash, '#later');
      assert.equal(await live.locator('#chapter-title').innerText(), 'Synthetic later era');

      // The unknown-link notice must follow the URL, as a fresh load of the same URL does.
      const unknown = 'Unknown record link. Use Search or Text view to choose a historical episode.';
      const status = (page) => page.locator('#load-status').innerText();
      await live.evaluate(() => (location.hash = 'nope'));
      await live.locator('#load-status').filter({ hasText: unknown }).waitFor();
      await live.goBack();
      await live.waitForURL(/#later$/);
      if (process.env.COUNTRY_SELECTION_SCREENSHOTS)
        await live.screenshot({
          path: path.join(process.env.COUNTRY_SELECTION_SCREENSHOTS, `unknown-back-${viewport.width}.png`),
        });
      assert.equal(await status(live), '');
      assert.deepEqual(await selection(live, '#reading-selection article'), later);
      await view(live, 'text').click();
      await live.evaluate(() => (location.hash = 'nope'));
      await view(live, 'era').click();
      await fresh.goto(live.url());
      await fresh.locator('#load-status').filter({ hasText: unknown }).waitFor();
      if (process.env.COUNTRY_SELECTION_SCREENSHOTS)
        await live.screenshot({
          path: path.join(process.env.COUNTRY_SELECTION_SCREENSHOTS, `unknown-era-${viewport.width}.png`),
        });
      assert.equal(await status(live), unknown);

      await live.goto(`${url}?view=text&era=modern&from=1800#episode`);
      const text = await selection(live, '#text-selection article');
      assert.equal(text.title, 'Synthetic episode');
      assert.equal(text.hash, '#episode');
      assert(!(await live.locator('#record-list > #episode').isVisible()));
      if (process.env.COUNTRY_SELECTION_SCREENSHOTS)
        await live.screenshot({
          path: path.join(process.env.COUNTRY_SELECTION_SCREENSHOTS, `filtered-text-${viewport.width}.png`),
        });
      await view(live, 'era').click();
      await fresh.goto(live.url());
      assert.deepEqual(await selection(live, '#reading-selection article'), text);
      assert.deepEqual(await selection(fresh, '#reading-selection article'), text);
      assert.equal(await live.locator('#chapter-title').innerText(), 'Synthetic era');
      assert.equal(await live.locator('#year-from').inputValue(), '1800');
      assert.equal(await live.locator('#episodes button').count(), 0);
      if (process.env.COUNTRY_SELECTION_SCREENSHOTS)
        await live.screenshot({
          path: path.join(process.env.COUNTRY_SELECTION_SCREENSHOTS, `filtered-${viewport.width}.png`),
        });
      await live.close();
      await fresh.close();
    }

    async function observeTimeline(route, name) {
      if (name !== `${asset}timeline-adapter.js` || new URL(route.request().url()).search) return false;
      await route.fulfill({
        contentType: 'text/javascript',
        body: `
          import * as actual from './timeline-adapter.js?original';
          export const placementOf = actual.placementOf;
          export function renderGraphiti(options) {
            const control = actual.renderGraphiti(options);
            window.timelineSelection = () => control.selection()?.id ?? null;
            window.timelineDomain = () => control.snapshot().domain;
            return { ...control, reveal(id) {
              window.revealedEpisodes?.push(id);
              control.reveal(id);
            } };
          }`,
      });
      return true;
    }
    const filtered = await fixture(observeTimeline);
    await filtered.page.addInitScript(() => (window.revealedEpisodes = []));
    for (const [id, from, expected] of [
      ['episode', 1800, []],
      ['later', 1850, ['later']],
    ]) {
      await filtered.page.goto(`${url}?view=timeline&from=${from}#${id}`);
      await filtered.page.locator('#graph .gt-viewport').waitFor();
      await filtered.page.locator('#selection article').waitFor();
      assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), expected);
      assert.equal(await filtered.page.locator('#year-from').inputValue(), String(from));
    }
    const notice = filtered.page.locator('#selection [data-filter-notice]');
    assert.equal(await notice.count(), 0);
    await filtered.page.goto(`${url}?view=timeline&from=1800#episode`);
    await filtered.page.locator('#graph .gt-viewport').waitFor();
    await notice.waitFor();
    await filtered.page.locator('#filters-toggle').click();
    await filtered.page.locator('#reset').click();
    await notice.waitFor({ state: 'detached' });
    assert.equal(await filtered.page.locator('#selection h3').innerText(), 'Synthetic episode');
    assert.equal(await filtered.page.evaluate(() => window.timelineSelection()), 'episode');
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), ['episode']);
    await filtered.page.locator('#year-from').fill('1800');
    await filtered.page.locator('#filters-panel').getByRole('button', { name: 'Apply' }).click();
    await notice.waitFor();
    assert.equal(await notice.count(), 1);
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), ['episode']);
    console.log('Timeline filter notice: cleared by Reset (episode selected) and restored by Apply');

    await filtered.page.goto(`${url}?view=timeline`);
    await filtered.page.locator('#graph .gt-viewport').waitFor();
    await view(filtered.page, 'text').click();
    await filtered.page.locator('#later h3 a').click();
    await view(filtered.page, 'timeline').click();
    await filtered.page.locator('#selection article').waitFor();
    assert.equal(await filtered.page.locator('#selection h3').innerText(), 'Synthetic later episode');
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), ['later']);
    const timelineLink = filtered.page.url();
    await filtered.page.goBack();
    await filtered.page.locator('body[data-view="text"]').waitFor();
    await filtered.page.goForward();
    await filtered.page.locator('#selection article').waitFor();
    assert.equal(filtered.page.url(), timelineLink);
    assert.equal(await filtered.page.locator('#selection h3').innerText(), 'Synthetic later episode');
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), ['later', 'later']);
    console.log('Warm Timeline: both the view switch and forward navigation revealed the linked episode');

    await filtered.page.goto(`${url}?view=timeline&from=1950#later`);
    await filtered.page.locator('#graph .gt-viewport').waitFor();
    await notice.waitFor();
    const filteredLink = filtered.page.url();
    await openCatalogue(filtered.page);
    await timelineNode(filtered.page, 'newer').press('Enter');
    const visibleLink = filtered.page.url();
    assert.equal(visibleLink, filteredLink.replace(/#later$/, '#newer'));
    assert.equal(await filtered.page.evaluate(() => window.timelineSelection()), 'newer');
    await filtered.page.goBack();
    await notice.waitFor();
    assert.equal(filtered.page.url(), filteredLink);
    assert.equal(await filtered.page.locator('#selection h3').innerText(), 'Synthetic later episode');
    assert.equal(await filtered.page.evaluate(() => window.timelineSelection()), null);
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), []);
    await filtered.page.goForward();
    await filtered.page.locator('#selection').getByRole('heading', { name: 'Synthetic newer episode' }).waitFor();
    assert.equal(filtered.page.url(), visibleLink);
    assert.equal(await filtered.page.evaluate(() => window.timelineSelection()), 'newer');
    assert.deepEqual(await filtered.page.evaluate(() => window.revealedEpisodes), ['newer']);
    await filtered.page.close();

    let releaseModule;
    const delay = new Promise((resolve) => (releaseModule = resolve));
    const { page, requests } = await fixture(async (_route, name) => {
      if (name === `${asset}timeline-adapter.js`) await delay;
    });
    await page.goto(`${url}?view=text`);
    const stylesheet = page.waitForRequest(
      (request) => new URL(request.url()).pathname === `${asset}timeline-browser.css`,
      { timeout: 3000 },
    );
    await view(page, 'timeline').click();
    await stylesheet;
    await view(page, 'era').click();
    await view(page, 'timeline').click();
    await view(page, 'text').click();
    releaseModule();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('body').getAttribute('data-view'), 'text');
    assert.equal(await page.locator('#graph .gt-viewport').count(), 0);
    await view(page, 'timeline').click();
    await page.locator('#graph .gt-viewport .gt-surface > svg').waitFor();
    assert.equal(requests.filter((name) => name === 'timeline-adapter.js').length, 1);
    assert.equal(requests.filter((name) => name === 'timeline-browser.css').length, 1);
    console.log('Delayed module: CSS started in parallel, fast switching shared one load, and Timeline painted');
    await page.close();

    let releasePhoneModule;
    const phoneModule = new Promise((resolve) => (releasePhoneModule = resolve));
    const phone = await fixture(
      async (_route, name) => {
        if (name === `${asset}timeline-adapter.js`) await phoneModule;
      },
      { width: 390, height: 844 },
      true,
    );
    try {
      await phone.page.goto(`${url}?view=timeline&campaign=fixture#episode`, { waitUntil: 'domcontentloaded' });
      const sheet = phone.page.locator('#record-dialog');
      const heading = sheet.getByRole('heading', { name: 'Synthetic episode' });
      await heading.waitFor();
      const linkedUrl = phone.page.url();
      const unselectedUrl = linkedUrl.replace(/#episode$/, '');
      const historyLength = await phone.page.evaluate(() => history.length);
      await sheet.evaluate((dialog) => {
        dialog.addEventListener('close', () => (dialog.dataset.dismissed = 'true'), { once: true });
      });
      await phone.page.locator('#back-to-timeline').tap();
      await phone.page.locator('#record-dialog[data-dismissed="true"]').waitFor({ state: 'attached' });
      assert.equal(phone.page.url(), unselectedUrl);
      assert.equal(await phone.page.evaluate(() => history.length), historyLength);
      releasePhoneModule();
      await openCatalogue(phone.page);
      const entry = timelineNode(phone.page, 'episode');
      const range = phone.page.locator('#graph .gt-range');
      const before = await range.innerText();
      await entry.tap();
      await heading.waitFor({ timeout: 5000 });
      assert.equal(await range.innerText(), before);
      assert.equal(new URL(phone.page.url()).hash, '#episode');

      await sheet.evaluate((dialog) => {
        delete dialog.dataset.dismissed;
        dialog.addEventListener('close', () => (dialog.dataset.dismissed = 'true'), { once: true });
      });
      await phone.page.locator('#back-to-timeline').tap();
      await phone.page.locator('#record-dialog[data-dismissed="true"]').waitFor({ state: 'attached' });
      await phone.page.getByRole('button', { name: 'Key and lists', exact: true }).tap();
      await phone.page.locator('#filters-toggle').tap();
      await phone.page.locator('#year-to').fill('1900');
      await phone.page.locator('#filters-panel').getByRole('button', { name: 'Apply' }).tap();
      assert.equal(new URL(phone.page.url()).searchParams.get('to'), '1900');
      await openCatalogue(phone.page);
      const filteredRange = await range.innerText();
      await entry.tap();
      await heading.waitFor({ timeout: 5000 });
      assert.equal(await range.innerText(), filteredRange);
      assert.equal(new URL(phone.page.url()).hash, '#episode');

      const filteredLink = phone.page.url();
      const filteredTimeline = filteredLink.replace(/#episode$/, '');
      await phone.page.goBack();
      await sheet.waitFor({ state: 'hidden' });
      assert.equal(phone.page.url(), filteredTimeline);
      assert.equal(await range.innerText(), filteredRange);
      await phone.page.goForward();
      await heading.waitFor();
      assert.equal(phone.page.url(), filteredLink, 'Programmatic close preserves the Forward entry');
      const reopenedLength = await phone.page.evaluate(() => history.length);
      await phone.page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
      assert.equal(phone.page.url(), filteredTimeline);
      assert.equal(await phone.page.evaluate(() => history.length), reopenedLength);
      await phone.page.reload();
      await range.waitFor();
      assert.equal(await sheet.isVisible(), false, 'Reload keeps dismissed details closed');
      assert.equal(phone.page.url(), filteredTimeline);
      await phone.page.close();
    } finally {
      releasePhoneModule();
    }

    let fail = true;
    const retry = await fixture(async (route, name) => {
      if (!fail || name !== `${asset}timeline-adapter.js`) return false;
      await route.abort();
      return true;
    });
    await retry.page.goto(`${url}?orientation=horizontal#episode`);
    const button = retry.page.getByRole('button', { name: 'Retry', exact: true });
    await button.waitFor();
    assert.equal(await retry.page.locator('link[href*="timeline-browser.css"]').count(), 0);
    fail = false;
    await button.click();
    await retry.page.locator('#graph .gt-viewport[data-orientation="horizontal"] .gt-surface > svg').waitFor();
    await retry.page.locator('#selection').getByRole('heading', { name: 'Synthetic episode' }).waitFor();
    assert.equal(await retry.page.locator('#orientation').getAttribute('aria-pressed'), 'true');
    assert.equal(new URL(retry.page.url()).hash, '#episode');
    console.log(
      'Failed import: CSS cleaned up; Retry painted the horizontal timeline and preserved the episode deep link',
    );
    await retry.page.close();

    let releaseStyles;
    const holdStyles = new Promise((resolve) => (releaseStyles = resolve));
    const timeout = await fixture(async (route, name) => {
      if (name !== `${asset}timeline-browser.css`) return false;
      await holdStyles;
      await route.abort();
      return true;
    });
    try {
      await timeout.page.clock.install();
      const stalled = timeout.page.waitForRequest(
        (request) => new URL(request.url()).pathname === `${asset}timeline-browser.css`,
      );
      await timeout.page.goto(url, { waitUntil: 'domcontentloaded' });
      await stalled;
      await timeout.page.clock.runFor(4000);
      await timeout.page.getByRole('button', { name: 'Retry', exact: true }).waitFor({ timeout: 6500 });
      assert.equal(await timeout.page.locator('link[href*="timeline-browser.css"]').count(), 0);
      assert.equal(await timeout.page.locator('#graph .gt-viewport').count(), 0);
      await view(timeout.page, 'text').click();
      assert(await timeout.page.locator('#episode').isVisible());
      console.log('Stalled stylesheet: asset timeout removed the link and left Text usable');
    } finally {
      releaseStyles();
    }
  } finally {
    await browser?.close();
    await fs.rm(bundles, { recursive: true, force: true });
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
