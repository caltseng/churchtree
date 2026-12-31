# Navigation, citations and charts plan

Keep the static-first [architecture](README.md): country Text, Era, records and
sources are Pages content; Church History uses its existing versioned content
release. No new publishing, live service, data edits, generic router, shared
page semantics, chart-library migration or dependency on unreleased APIs.
These are hypotheses, not new work orders. All seven plan check-ins must land
before new implementation starts. Reconcile against main and the PRs below
before opening any follow-up; stop when the existing work meets the checks.

## CT1 — Narrow: make links restore the same history context

**Observed on main at `decc1953`.** In the offline two-era fixture from
[#480](https://github.com/caltseng/churchtree/pull/480), open `?view=text`,
click the later record's heading link, then click Era. The live URL is
`?view=era&era=example#later`, but the first chapter, first episode and its
evidence are visible. Paste that exact URL into a fresh tab: the later chapter,
later episode and its evidence are visible. This was reproduced with synthetic
data in Edge at 1440×900 with external requests blocked. In
[`controller.js`](../../app/country-history/controller.js), `readQuery` uses
the hash to choose the chapter on entry; the live view switch draws with the
old chapter, and `drawReading` can overwrite selection before it is restored.
Text, direct Era links and citation links into the visible detail already work
in their supported cases ([#474](https://github.com/caltseng/churchtree/pull/474)).

**Boundary.** Each page controller resolves its own URL to durable state before
drawing, on first load, live navigation and Back/Forward. Country owns
`view`, `era`, record hashes, search/lane/year filters and orientation. A known
episode hash takes precedence over a conflicting era; an explicitly linked
episode excluded by filters can still show evidence without joining the
filtered results or being sent to Graphiti as an unmounted card. Keep
`#record-list`, stable IDs, aliases and malformed-bound feedback. The country
chart viewport can still use entry-local `history.state`; do not turn it into
a new shareable route field. Phone sheet dismissal, controls, disclosures and
focus targets stay local. Dismissal must not prevent reopening the same record.
The phone sheet's **Read in Text** action keeps the record hash when switching
views; **Back to timeline** and Escape dismiss the selection instead.

Church History owns a different URL: presentation, branch and ancestry target
belong to [`explorer.js`](../../app/church-history/explorer.js) and
[`explorer-timeline.js`](../../app/church-history/explorer-timeline.js).
Trace from Relationships opens the calendar filtered to the lineage; Clear
returns to the prior presentation, branch/lane and visible range. A fresh
ancestry link must have the same supported return context. Keep uncertainty
and displayed ranges from [#473](https://github.com/caltseng/churchtree/pull/473);
do not equate ancestry with a country episode. Share browser-history mechanics
only if an actual duplication remains; do not share route fields or panel state.

**Ordered review slices and exit checks.**

1. **CT1a — Country controller and country browser checks.** Wait for the
   current dispositions of #480 (audit `55d873e3`) and
   [#481](https://github.com/caltseng/churchtree/pull/481) (`7c0bc4b1`),
   which already cover selection and phone dismissal respectively. No change
   leaves the reproduced mismatch; the smallest fix is #480's pre-draw
   resolution and #481's local selection cleanup, not a new router. Only
   take a residual transition if a failing case remains once they land.
   Extend the existing [chart-loading fixture](../../app/country-history/test-chart-loading.cjs)
   or [browser check](../../app/country-history/test-browser.cjs): exercise
   Text → Era → Timeline and Back/Forward offline on desktop and phone.
   Compare visible view, chapter, episode, evidence and filters with a fresh
   context at each copied URL; include a conflicting era, filtered episode,
   unknown episode and invalid bounds. On phone, Back/Esc must restore focus
   and the same row must reopen without resetting range. Keep existing link
   shapes; remove only the stale re-selection path proven redundant. Revert
   any residual controller change and its regression check together if the
   existing links or dismissal regress.

   **Closure.** [#490](https://github.com/caltseng/churchtree/pull/490) made
   the unknown-record notice follow the hash on redraw. Traversal also resolves
   the fragment when the query has not changed: unknown and empty links clear
   the previous Timeline detail or filtered Text selection, and only unknown
   links show the warning. A known link restores the episode and its evidence,
   including the warning if current filters exclude it. The synthetic browser
   check compares each step of Back twice and Forward twice with a fresh load
   in Timeline and filtered Text at 1440×900, 1227×870 (1.5×) and 390×844.
   It checks the filters, chart domain and orientation, and focus on the linked
   detail or its view when the detail closes. Era keeps its chapter fallback.

2. **CT1b — Church History explorer and timeline owners.** The local
   return-state fix landed in [#482](https://github.com/caltseng/churchtree/pull/482)
   independently of CT1a. Clear restores the prior presentation, branch
   filter, isolated lane and ordinary date range, but a range padded before
   the earliest record can still be clamped on return.

   [Graphiti #250](https://github.com/caltseng/graphiti/pull/250) merged the
   exact-range mount option (`initialViewDomain: "exact"` with the saved
   `initialView`). Church History still uses the vendored Graphiti revision
   `5b2d45e8`, which predates that API. Downstream adoption and verification
   of padded-range restoration are still pending. After adopting a supported
   revision, use
   [the ancestry browser check](../../app/church-history/test-graphiti-ancestry.cjs)
   for direct links, repeated Trace/Clear, Back/Forward, cross-lane lineage
   and fresh contexts; compare original and restored presentation, filter,
   lane and both range endpoints on desktop and phone, including a range
   padded before the earliest record. Keep existing links readable; retire
   only superseded return-state writes in the same change. Roll back the
   downstream change if prior URLs regress; do not repin as a workaround.

### Prevention check

CT1a's country controller reviewer owns the most likely drift: URL resolution
must drive rendering, not the reverse. The controller may send selection to
Text, Era or Graphiti; none may choose the durable URL state from its own
fallback. A new Era redraw that picks its featured record before resolving
`#later` violates that direction. The synthetic live-versus-fresh assertion
from #480 in the [country chart-loading check](../../app/country-history/test-chart-loading.cjs)
is the smallest local review check; require matching chapter, record, cited
evidence and hash, not just a matching URL.

On the mobile Timeline, Back to timeline and Escape clear the current record
fragment in place. A dialog closed by history traversal or a view change
does not rewrite the destination URL. If history traversal rebuilds the
Timeline and removes the dialog's opener, return lost focus to the chart.

## CT2 — Drop duplicate work: keep one context-citation contract

[#484](https://github.com/caltseng/churchtree/pull/484) (audit `255caf12`)
already shares [`collectCitationIds`](../../app/scripts/citation-references.cjs)
between [local validation](../../app/scripts/validate-data.cjs) and
[release compilation](../../app/scripts/content-release.cjs). Editorial
`citations` and nested `context_citations` must resolve against the existing
source index; compilation includes that evidence and rejects unknown IDs.
No change is preferred: the pre-release gap is closed. If a new discrepancy
is demonstrated, the content-release owner should fix the shared collector
or earliest divergent caller only, after the plan gate and independently of
CT1. Compare a missing nested source and valid mixed references through both
paths with fresh processes; the same valid inputs must preserve evidence,
historical semantics and emitted content. Use the existing
[release tests](../../app/scripts/test-content-release.cjs) and
[build guards](../../app/scripts/test-build-guards.cjs). No migration or removal
is needed now; if a residual caller needs migration, preserve diagnostics and
remove only its duplicate traversal, with a one-commit rollback.

## CT3 — Defer: chart integration only on evidence

[#479](https://github.com/caltseng/churchtree/pull/479) (audit `124a26d9`)
already loads the country chart only on Timeline and leaves a readable
fallback. [#486](https://github.com/caltseng/churchtree/pull/486) documents the
asset path and check prerequisites. The supported boundary is the
[vendored Graphiti browser runtime](README.md#graphiti-rendering), its
[`loader.js`](../../app/graphiti/loader.js) and the host's
[timeline adapter](../../app/shared/graphiti-timeline.mjs); route and evidence
stay with the page, rendering and chart interactions with the adapter/runtime.
Do not import internal or unpublished entry points.

No change unless a remaining problem is measured after CT1 and the related
PRs. Baseline on the inspected revision: zero Graphiti requests in each cold
Text and Era fixture. No Timeline request count or timing improvement is
claimed. The chart integration owner should run the chart-loading fixture
against the same pinned build, with external traffic blocked, separate cold
contexts and request counts by Graphiti asset. Compare direct Timeline links
and fast Text/Era/Timeline switching on desktop and phone. Keep zero requests
for cold Text/Era, one live chart mount, no duplicate successful asset loads
on warm switches and no stale mount stealing focus. Force an asset failure
and verify the accessible fallback and supported recovery, then use the
existing [calendar scale check](../../app/church-history/test-calendar-scale.cjs)
if touching the Church History renderer. If a measurable duplicate request
or mount remains, fix the offending caller, remove only that obsolete load
path, and roll back that caller change if fallback or parity regresses. Stop
if the checks pass; no vendored revision change or other page migration.

[#472](https://github.com/caltseng/churchtree/pull/472) already handles expired
Prayer Globe releases and is outside these slices. Open
[#16](https://github.com/caltseng/churchtree/pull/16) concerns historical
hosting, not this boundary; retain both architecture links if it lands.
