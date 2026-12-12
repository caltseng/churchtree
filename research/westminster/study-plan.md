# Westminster study layer

## Aim and limits

Keep the 1647/Schaff confession unchanged and central. Every chapter receives optional, substantive editorial notes, not a claim to an exhaustive commentary or a guide to a denomination’s current subscription requirements. Notes compare selected primary standards and documented revisions, explaining context with historical scholarship. Modern commentary is paraphrased; sources are linked at the claim level.

## Research sequence

1. Establish the baseline: hosted 1647 chapter/section numbering; distinguish the 1788 American revisions, later Presbyterian revisions, and other confessions rather than treating them as one standard.
2. Read authoritative primary comparisons: OPC’s published Confession, Savoy Declaration (1658), Second London Baptist Confession (1677/1689), Augsburg Confession (1530), Canons of Dort (1618–19), Roman Catholic Catechism, and the Church of Scotland’s 1647 adopting act. Use Westminster Assembly Project and published historical scholarship for assembly context.
3. Build a chapter coverage matrix. For every chapter: a grounded explanation of an important historical or interpretive issue and at least one specific, accurately scoped comparison, revision or contextual note. Do not manufacture a disagreement or a formal exception just to fill a slot.
4. Distinguish note kinds: historical context; doctrinal comparison; textual revision; formal subscription procedure. A different confession is evidence of a doctrinal comparison, not evidence that a Presbyterian church permits an exception. A denominational revision is a changed text, not an individual exception. Subscription decisions require jurisdiction, date, and the actual decision or rule.
5. Check each claim against the cited section, retain source locators and research limits, and paraphrase modern material. State where a note is a comparison/inference rather than a recorded assembly motive. Avoid attributing one fixed position to every Baptist, Lutheran, Catholic, Presbyterian or Reformed church.
6. Integrate only after all 33 chapters are covered. Validate source references, chapter/section references, coverage and editorial/text separation; run browser tests for no-JS access, direct note links, keyboard focus, mobile behavior and theme compatibility.

## Data contract (version 1)

`history/westminster/study-sources.json`: registry keyed by stable IDs. Each source stores title, author/institution, document date/edition, URL, source type (primary/historical scholarship), jurisdiction/scope, date accessed, and reuse treatment. Sources are identified editions, not generic denominational labels.

`history/westminster/study-notes.json`: schemaVersion, baselineEdition, lastReviewed, editorialPolicy, researchLimits, subscriptionScope, and chapters. Each chapter has chapter number, a short orientation, and entries. Each entry has a stable `id`, `kind`, title, relevant `sections`, paraphrased `body`, and `citations` (source ID, specific locator, and supporting scope). Each entry carries `reviewStatus` and `reviewedOn`. Orientation is navigation/editorial framing, not an additional unsupported historical claim.

Stable reader addresses: `#study-N` for chapter notes, `#note-N-slug` for an individual entry, existing `#chapter-N` and `#section-N-S` unchanged. Notes are compiled into the HTML so no-JavaScript readers can open them. The JSON is independently usable and retained alongside generated HTML.

## Interface

A small “Go deeper” disclosure after the chapter heading/section index. Closed by default; no inline commentary interrupts the confession. Expanded content is visibly labeled “Editorial study notes,” distinguishes note types, links relevant original sections, supplies claim-level citations and further reading, and offers “Return to the confession.” Use native disclosure semantics and keyboard support. Direct study/note links reveal the correct chapter and open its notes. Close/reopen preserves the text and chapter position. Shared theme tokens govern colors; no separate palette or new dependency.

## Acceptance checks

- All 33 chapters have substantive, sourced notes; all source IDs/URLs/section references resolve structurally.
- Notes identify specific standards and dates, and distinguish changes in wording from differences in belief and formal subscription decisions.
- Primary text JSON is byte-for-byte unchanged by this feature; generated passage text matches it.
- No modern commentary is reproduced verbatim. Registry and reader disclose research limits and further reading.
- Reader remains calm with disclosures closed, usable at 320px and on desktop, navigable by keyboard, and complete without JavaScript.
- Existing reader checks remain compatible with `CHURCHTREE_TEST_ROOT=dist` and Playwright CI environment variables.

`app/westminster/study-build.cjs` enforces the structural checks on every build; `app/westminster/test-study.cjs` covers the reader behavior. Chapter coverage lives in `history/westminster/study-notes.json`, and the PCA comparison in [the audit memo](pca-audit.md).

## Editorial boundaries

Notes are a source-checked editorial layer, not independent peer review or an exhaustive history of interpretation. Comparisons cite named documents rather than generalizing about a whole tradition. Committee reports, adopted revisions and individual subscription allowances remain distinct: an entry claiming an actual allowance must cite the court, date, record and precise permitted difference, never infer permission from a view's existence.

