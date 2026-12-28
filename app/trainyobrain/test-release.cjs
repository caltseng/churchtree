'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { importPage } = require('./release.cjs');

const mainHead =
  '<title>TrainYoBrain · Main Branch</title>\n<link rel="canonical" href="https://main-branch.com/trainyobrain/">\n';
const mainHeader = '<header class="site-header">Main Branch</header>';

const page = (title, canonical = '') => `<!doctype html>
<html lang="en" class="tyb">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    ${canonical}<link rel="icon" href="./brand/trainyobrain-icon.svg">
    <title>${title}</title>
    <link rel="manifest" href="./brand/manifest.json">
    <script type="module" src="./assets/index.js"></script>
  </head>
  <body>
    <header id="standalone-header">
      <h1>TrainYoBrain</h1>
      <nav class="game-nav" aria-label="Direct game links"><a href="./">Home</a></nav>
    </header>
    <main id="play"></main>
  </body>
</html>
`;

function assertImported(html) {
  assert.match(html, /<head>\n<title>TrainYoBrain · Main Branch<\/title>/);
  assert.equal(html.match(/rel="canonical"/g).length, 1);
  assert.match(html, /<link rel="canonical" href="https:\/\/main-branch\.com\/trainyobrain\/">/);
  assert.doesNotMatch(html, /trainyobrain\.com/);
  assert.equal(html.match(/<title>/g).length, 1);
  assert.match(html, /<link rel="manifest" href="\.\/brand\/manifest\.json">/);
  assert.match(html, /<script type="module" src="\.\/assets\/index\.js"><\/script>/);
  assert.match(html, /<header class="site-header">Main Branch<\/header>\n<nav hidden style="display:none"/);
  assert.doesNotMatch(html, /standalone-header/);
}

test('imports the legacy TrainYoBrain title', () => {
  assertImported(importPage(page('TrainYoBrain'), mainHead, mainHeader));
});

test('imports a descriptive title and replaces the standalone canonical', () => {
  const canonical = '<link rel="canonical" href="https://trainyobrain.com/">\n    ';
  assertImported(
    importPage(page('Free Math &amp; Word Games for Kids | TrainYoBrain', canonical), mainHead, mainHeader),
  );
});

test('drops a standalone canonical that follows the title', () => {
  const html = page('TrainYoBrain').replace(
    '<link rel="manifest"',
    '<link rel="canonical" href="https://trainyobrain.com/">\n    <link rel="manifest"',
  );
  assertImported(importPage(html, mainHead, mainHeader));
});

test('links to standalone game guides while preserving embedded game links', () => {
  const html = page('TrainYoBrain').replace(
    '</main>',
    `</main>
    <footer id="game-guides">
      <a href="./games/array-multiply/">Array Multiply</a>
      <a href="./?game=arcade">Play Arcade</a>
    </footer>`,
  );
  const imported = importPage(html, mainHead, mainHeader);
  assert.match(imported, /href="https:\/\/trainyobrain\.com\/games\/array-multiply\/"/);
  assert.doesNotMatch(imported, /href="\.\/games\//);
  assert.match(imported, /href="\.\/\?game=arcade"/);
});

test('rejects empty or markup-containing titles', () => {
  for (const title of ['', '   ', '<b>TrainYoBrain</b>', 'Train<span>Yo</span>Brain']) {
    assert.throws(() => importPage(page(title), mainHead, mainHeader), /TrainYoBrain page shell did not match/, title);
  }
});
