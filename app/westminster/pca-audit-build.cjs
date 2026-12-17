'use strict';
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  assert = require('node:assert/strict');
const history = path.resolve(__dirname, '../../history/westminster');
const audit = JSON.parse(fs.readFileSync(path.join(history, 'pca-audit.json'), 'utf8'));
const primary = fs.readFileSync(path.join(history, 'content.json'));
assert.equal(audit.schemaVersion, 1);
assert.equal(
  crypto.createHash('sha256').update(primary.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'),
  audit.baseline.sha256,
  'PCA audit baseline changed: re-audit before rebuilding',
);
const text = JSON.parse(primary);
assert.equal(audit.chapters.length, 33);
assert.equal(audit.comparison.sections, 171);
const changed = [];
for (const [i, c] of audit.chapters.entries()) {
  assert.equal(c.chapter, i + 1);
  assert.equal(c.historicalSections, text.chapters[i].sections.length);
  assert.equal(c.sectionMap.length, c.historicalSections);
  assert(['substantive-difference', 'no-substantive-difference'].includes(c.status));
  assert.equal(c.status === 'substantive-difference', c.changes.length > 0);
  if (c.changes.length) changed.push(c.chapter);
  const mapped = c.sectionMap
    .map((m, j) => {
      assert.equal(m.historicalSection, j + 1);
      return m.pcaSection;
    })
    .filter((n) => n !== null);
  assert.deepEqual(
    mapped,
    Array.from({ length: c.pcaSections }, (_, j) => j + 1),
    'Every PCA section must have a unique historical mapping',
  );
  assert.equal(c.reviewStatus, 'source-checked-editorial');
  assert(c.citations.length && c.summary && c.reviewedOn);
  for (const d of c.changes) {
    assert(d.summary && d.title && d.notSubscriptionException === true);
    assert(d.historicalSections.every((n) => n >= 1 && n <= c.historicalSections));
    assert(d.pcaSections.every((n) => n >= 1 && n <= c.pcaSections));
  }
  for (const v of c.wordingVariants) {
    assert(['presentation', 'wording', 'transcription-review', 'comparison-print-review'].includes(v.kind));
    assert(v.summary && v.sections.every((n) => n >= 1 && n <= c.historicalSections));
  }
}
assert.deepEqual(changed, [20, 22, 23, 24, 25, 31]);
const { escReader: esc } = require('../shared/html-escape.js');
function render(number, citations) {
  const c = audit.chapters[number - 1];
  const flags = c.wordingVariants.filter((v) => v.kind.endsWith('review'));
  const evidence = citations(c.citations, `pca-${number}`);
  return `<section class="pca-comparison" id="pca-${number}" aria-labelledby="pca-${number}-title" tabindex="-1"><p class="eyebrow">EDITION AUDIT · PCA OFFICIAL 2022 PUBLICATION</p><div class="pca-title"><h4 id="pca-${number}-title">Compared with the PCA-adopted confession</h4><a href="#pca-${number}" aria-label="Permanent link to chapter ${number} PCA comparison">#</a></div><p class="pca-status" data-status="${c.status}">${c.status === 'substantive-difference' ? 'Substantive adopted-text differences' : 'No substantive doctrinal difference identified'}</p><p class="pca-summary">${esc(c.summary)}${evidence.markers}</p>${flags.length ? '<p class="pca-transcript-warning">Text/source review flags are recorded below.</p>' : ''}${c.changes.length ? `<ul class="pca-changes">${c.changes.map((d) => `<li><h5>${esc(d.title)}</h5><p class="note-sections">Historical ${d.historicalSections.map((s) => `<a href="#section-${number}-${s}" data-study-return>${number}.${s}</a>`).join(', ')} → ${d.pcaSections.length ? 'PCA ' + d.pcaSections.map((s) => number + '.' + s).join(', ') : 'no corresponding PCA section'}</p><p>${esc(d.summary)}</p></li>`).join('')}</ul>` : ''}${number === 31 ? `<table class="pca-numbering"><caption>Chapter 31 section map</caption><thead><tr><th scope="col">Historical edition</th><th scope="col">PCA edition</th></tr></thead><tbody>${c.sectionMap.map((m) => `<tr><td><a href="#section-31-${m.historicalSection}" data-study-return>31.${m.historicalSection}</a></td><td>${m.pcaSection === null ? 'Omitted' : '31.' + m.pcaSection + (m.historicalSection === 1 ? ' · expanded' : '')}</td></tr>`).join('')}</tbody></table>` : ''}${evidence.list}${c.wordingVariants.length ? `<details class="pca-variants" id="pca-${number}-variants"><summary>Wording &amp; transcript review <span>${c.wordingVariants.length}</span></summary><ul>${c.wordingVariants.map((v) => `<li><span class="pca-variant-kind">${v.kind === 'transcription-review' ? 'Hosted transcript review' : v.kind === 'comparison-print-review' ? 'PCA printing review' : v.kind === 'presentation' ? 'Presentation' : 'Wording variant'}</span><p class="note-sections">On ${v.sections.map((s) => `<a href="#section-${number}-${s}" data-study-return>${number}.${s}</a>`).join(', ')}</p><p>${esc(v.summary)}</p></li>`).join('')}</ul></details>` : ''}</section>`;
}
function renderMethod(citations) {
  const evidence = citations(
    [
      {
        sourceId: 'pca-wcf-2022',
        locator: 'All 33 chapters, pp. 1–151',
        supports: 'Direct chapter/section comparison',
      },
      {
        sourceId: 'pca-wcf-preface',
        locator: 'Title/copyright pages and preface pp. vii–xi',
        supports: 'PCA publication identity and revision history',
      },
    ],
    'pca-audit-method',
  );
  return `<section id="pca-audit-method" tabindex="-1"><h3>The PCA edition audit</h3><p>All 33 chapters were compared directly with the official PCA-published confession linked below. Six chapters contain substantive adopted-text differences; 27 have no substantive doctrinal revision identified. Smaller wording differences and apparent transcript or printing errors are recorded separately. Chapter 31 maps five historical sections to four PCA sections.${evidence.markers}</p><p>The comparison is with the named official 2022 publication available on ${esc(audit.reviewedOn)}, not a claim that all Presbyterian editions or individual subscriptions are identical. Adopted-wording differences are not permission for individual subscription exceptions. The historical transcript remains unchanged; its flagged readings need a separate collation with the printed Schaff edition.</p>${evidence.list}<p>Body text was separated from Scripture proofs and their markers, all section sequences checked, and lexical differences reviewed. Spelling, punctuation and book-list layout are not classified as doctrinal amendments. Modern publisher commentary and the full modern edition are not reproduced.</p><p>New-edition copyright concerns new protected authorship; it does not extend protection to underlying public-domain material. That distinction is not blanket clearance for a modern edition’s notes or apparatus. <a href="https://www.copyright.gov/circs/circ14.pdf">U.S. Copyright Office Circular 14 ↗</a></p><p><a href="pca-audit.json">Download the chapter audit (JSON) ↓</a></p></section>`;
}
module.exports = { audit, render, renderMethod };
if (require.main === module)
  console.log(
    'PCA audit verified: 33 chapters; 6 changed; 27 without substantive adopted revision; unchanged baseline.',
  );
