'use strict';
const assert = require('node:assert/strict');
const proofs = require('../../history/westminster/scripture-proofs.json');
const text = require('../../history/westminster/content.json');
const { escReader: esc, citationMarker } = require('../shared/html-escape.js');
assert.equal(proofs.schemaVersion, 1);
assert.equal(proofs.chapters.length, text.chapters.length);
const sourceIDs = new Set();
const excludedIDs = new Set(proofs.source.excludedAmericanReferenceIds);
for (const [i, chapter] of proofs.chapters.entries()) {
  assert.equal(chapter.chapter, i + 1);
  assert.equal(chapter.sections.length, text.chapters[i].sections.length);
  for (const section of chapter.sections) {
    assert(section.groups.length, `Missing Scripture proofs in chapter ${i + 1}`);
    for (const group of section.groups) {
      assert(/^iv\.xvii\.ii-[\w.]+$/.test(group.sourceNote));
      assert(group.references.length);
      for (const ref of group.references) {
        assert(ref.reference && ref.sourceLabel && !sourceIDs.has(ref.sourceId));
        assert(!excludedIDs.has(ref.sourceId), 'American additions must not enter the historical proof list');
        sourceIDs.add(ref.sourceId);
      }
    }
  }
}
function render(chapter, section) {
  const groups = proofs.chapters[chapter - 1].sections[section - 1].groups;
  const count = groups.reduce((total, group) => total + group.references.length, 0);
  const target = (group) => `proof-source-${chapter}-${section}-${group.sourceNote}`;
  return `<details class="scripture-proofs" id="proofs-${chapter}-${section}"><summary>Scripture references <span>${count}</span></summary><div><ul>${groups.map((group) => `<li>${group.references.map((ref) => `<a href="${esc('https://www.biblegateway.com/passage/?search=' + encodeURIComponent(ref.reference) + '&version=ASV')}">${esc(ref.reference)}</a>`).join('; ')}&nbsp;${citationMarker(Number(group.sourceNumber), target(group), 'Christian Classics Ethereal Library', 'proof-source')}</li>`).join('')}</ul><ul class="note-citations">${groups.map((group) => `<li id="${esc(target(group))}" tabindex="-1"><strong>[${esc(group.sourceNumber)}]</strong> Christian Classics Ethereal Library · <a href="${esc(proofs.source.url)}#fna_${esc(group.sourceNote)}">${esc(proofs.source.title)}</a></li>`).join('')}</ul></div></details>`;
}
module.exports = { render, proofs };
