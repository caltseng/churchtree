'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { anchors, checkDocs, classify, templated } = require('./check-doc-links.cjs');

function fixture(files) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-links-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(base, name)), { recursive: true });
    fs.writeFileSync(path.join(base, name), text);
  }
  return base;
}

const guide = [
  '---',
  'name: front-matter-is-not-a-heading',
  '---',
  '# Guide',
  '## Notes',
  '## Notes',
  'Notes',
  '-----',
  '## `npm run ci` & [Pages](https://example.com)!',
  '<a id="custom-target"></a>',
  '<a name="legacy-target"></a> <div id="div-target"></div> <div name="div-name"></div> <abbr name="abbr-name">x</abbr>',
  '```md',
  '# Inside a fence',
  '```',
].join('\n');

test('anchors follow GitHub slugs, duplicate suffixes and explicit IDs', () => {
  assert.deepEqual(
    [...anchors(guide)].sort(),
    [
      'custom-target',
      'div-target',
      'guide',
      'legacy-target',
      'notes',
      'notes-1',
      'notes-2',
      'npm-run-ci--pages',
    ].sort(),
  );
});

test('same- and cross-document anchors are validated', () => {
  const base = fixture({
    'docs/guide.md':
      guide +
      '\n[ok](#notes-2) [bad](#notes-3) [id](#custom-target) [fenced](#inside-a-fence) ' +
      '[name](#legacy-target) [div-name](#div-name)',
    'docs/other.md':
      '[ok](guide.md#npm-run-ci--pages) [root](/docs/guide.md#notes-1) [bad](guide.md#missing) ' +
      '[top](guide.md#) [script](run.cjs#L2) [web](https://example.com/#x)',
    'docs/run.cjs': '',
  });
  const result = checkDocs([path.join(base, 'docs/guide.md'), path.join(base, 'docs/other.md')], base);
  assert.deepEqual(result.errors, [
    'docs/guide.md: #notes-3 (missing anchor #notes-3)',
    'docs/guide.md: #inside-a-fence (missing anchor #inside-a-fence)',
    'docs/guide.md: #div-name (missing anchor #div-name)',
    'docs/other.md: guide.md#missing (missing anchor #missing)',
  ]);
  assert.equal(result.anchors, 9);
  assert.deepEqual(result.untested, ['docs/other.md: run.cjs#L2']);
  assert.equal(result.external.length, 2);
});

test('missing local paths remain errors', () => {
  const base = fixture({ 'a.md': '[gone](missing.md#x)' });
  assert.deepEqual(checkDocs([path.join(base, 'a.md')], base).errors, ['a.md: missing.md']);
});

test('external outcomes are classified without network access', () => {
  assert.equal(classify({ status: 200 }), 'ok');
  assert.equal(classify({ status: 301, location: '/x' }), 'redirect');
  assert.equal(classify({ status: 404 }), 'not found');
  assert.equal(classify({ status: 403 }), 'blocked');
  assert.equal(classify({ status: 503 }), 'transient');
  assert.equal(classify({ error: 'timeout' }), 'transient');
  assert(templated.test('https://api.github.com/repos/{owner}/{repo}'));
  assert(!templated.test('https://github.com/caltseng/churchtree'));
});
