---
name: prayer-globe-research-audit
description: Independently verify the accuracy, sourcing, and publication safety of Prayer Globe country and city briefings in World overview and Christian prayer modes; document evidence, repair claims, and re-audit.
---

# Prayer Globe research audit

Use for new, changed, or existing Prayer Globe research. Read repository
`AGENTS.md` and the [Prayer Globe maintainer guide](../../../docs/prayer-globe.md).
Audit canonical `app/prayer-globe/briefings/*.json` against the roster in
`app/prayer-globe/places.json`. Do not expand the roster or change how the Go
content service, static route, or fallback deliver briefings as part of a research audit.

## Retrieval and model cost

Prefer deterministic authoritative APIs and search when feasible. For LLM-assisted
discovery or structured extraction, default to the lowest-cost capable model; do
not generate factual claims from memory. Escalate to a frontier model for difficult
source discovery, ambiguous or conflicting evidence, or nuanced synthesis. In all
cases, record source URLs and dates and verify claims against the actual source
material; model choice never substitutes for evidence.

## Scope and evidence

For Christian-content refreshes, also read the
[research skill](../prayer-globe-research/SKILL.md). Check that discovery read the
full Operation World country profile and associated calendar **More** themes,
or recorded an actual access gap, then checked local Christian voices. OW's
2010/2015 or undated material is not current evidence. Its terms do not authorize
online republication: verify the independently sourced original synthesis, not
a copied outline, close paraphrase or imported figures.

Audit substantive church life, discipleship/local leadership, Scripture and
accessibility, respectful witness and compassionate service, not just field
presence or institution names. Apply the country-name-swap check. Attribute
ministry self-reports; one network is not a national sample. On city pages,
check actual local evidence or visible `country-context` scope. Hold unsafe
identifying details rather than requiring dangerous local specificity.

Check `christianResearch.researchedOn` and its scope note separately from
whole-profile dates: reviewing church items must not freshly stamp old statistics,
news or unrelated records. Verify `accessedOn` against the evidence log and keep
publication/reference dates distinct. Research registers under
`app/prayer-globe/research/` are audit inputs, not evidence that a source was read.

Flag research, check or review stamps, extra dates, method notes or review-status
disclaimers in public copy; allow one plain update date, the Christian scope note
and the overdue "review due" marker.

For an editorial-only point-first pass, compare every changed passage with its
previous supported meaning and the existing evidence/locators. Reopen evidence
where meaning is ambiguous or a factual premise changes; do not repeat the
completed full research or label the edit a new repull. Preserve research,
review, source access/publication and event/reference dates, source records,
IDs, measures and geographic labels. Leave historical audit snapshots intact
and report editorial coverage and exceptions separately.

Read all public context and item titles, summaries and prayer priorities for
source-led narration, including later sentences. Factual passages should lead
with the meaningful fact; prayer priorities with the actual request, thanksgiving
or need. "The Bible Society describes..." and "According to..." are not the point.
An organization may still be a genuine ministry or prayer subject. Verify that
reference links follow the point in the actual rendered country and city views.
Keep full provenance in references/notes and essential historical, geographic,
uncertainty, allegation and institutional self-report qualifications beside the
claim. Never fix source-first style by silently upgrading a report into fact.

1. Record the candidate revision, retrieval date, actual supported as-of dates,
   place IDs, and planned coverage. For publication, verify every new or changed
   claim, statistic, citation, and affected dependent claim in both modes.
   For an existing-portfolio spot audit, declare the selection rule and exact
   manifest before reporting: include country and city, different source types,
   shared and prayer-only content, and available, derived and unavailable
   measures where present. Prioritize recent or disputed claims, boundary and
   denominator mismatches, and rights and safety risks; expand a sample wherever
   an error may affect other records. List exclusions; a sample is not whole-profile
   or roster approval.
2. Break each sampled context, title, summary, measure, and factual premise in
   a prayer focus into verifiable claims. Open each cited source independently
   of the briefing's interpretation. Find the actual passage, question, table
   row/column, figure or timestamp. Record source ID, publisher, title, direct
   link, locator, access date, publication date, and event/reference dates.
   Inspect definitions, methods, footnotes and coverage before deciding what it
   supports. Search snippets, inaccessible text, and an HTTP success are not evidence.
3. Prefer authoritative primary evidence appropriate to the claim, including
   local-language sources when useful. Distinguish reporting of an allegation or
   an institution's own activities from independently established facts.
   Compare independent evidence for consequential, disputed or sweeping claims;
   multiple pages using one dataset or newswire are one evidence family. Record
   contradictions and limits rather than averaging incompatible results.

## Decision checks

| Check | What to establish |
| --- | --- |
| Geography and population | Match the source's actual country, jurisdiction, municipality, metro or UN Degree of Urbanisation boundary. If using a defensible city proxy, label its boundary and limitations; never present it as the roster city's footprint. Keep national figures only in labelled Country context on city pages. Preserve age, resident/household/respondent base, exclusions and survey weights; do not multiply an adult share by the all-ages population. |
| Spiritual measures | Preserve the source's exact classification and question wording in the definition or locator as needed. Distinguish affiliation from attendance, membership or belief; Protestant from evangelical, born again, Pentecostal/charismatic and combined survey items. Keep estimates attributed, with the source's rounding, suppressed values, margins and uncertainty. Treat differences in definitions as differences in measures, not as a range or a trend. |
| Calculations | Recompute derived values from cited inputs with the same geography, denominator and reference period. Show numerator, denominator or operands, formula, units, precision and uncertainty. Check overlap or omitted categories before summing, distinguish percentages from percentage points, and never turn `<1%` or suppressed counts into zero. Give a partial sum a partial label; do not infer an unreported total from rounded categories. |
| Time | Distinguish publication, event, fieldwork/reference period, retrieval and profile review. Check dated developments against the 90-day window as of the audit and the profile's 180-day review threshold. Use event dates, not an article's update date as a substitute, and check for superseding reporting when status can change. Keep older evidence as dated background; never refresh `reviewedOn` for a spot check or change `researchedOn` just because content was rebuilt. |
| Rights and safety | Open the publisher's applicable reuse terms; record the terms URL, permission basis and required notices. Use original attributed summaries, not copied text, graphics, tables or translations without a clear basis. Follow the maintainer guide's source exclusions. Withhold names or identifying combinations about vulnerable people, house churches and converts, including small cells, locations, links and metadata that could enable re-identification. Public accessibility is not clearance; do not copy private records into findings or publication artifacts. |
| Mode and presentation | World overview stays neutral and attributed; Christian prayer adds church measures, church conditions and editorial `prayerFocus` without invented factual premises, written prayers or Bible verses. Check for overclaiming in titles, not only bodies. Confirm changed claims and source links render in their intended modes, including static access, and that scope/critical caveats remain near the claim while full locators, definitions and notes stay in the linked notes section. |

## Findings, repairs, and release

Record one row per claim or coherent set of claims:
**priority · place ID / file / field or record ID · mode · claim · disposition ·
source ID / URL / locator / dates · geographic and population scope · reason ·
action or next evidence needed**. Keep the audit report safe to share.

- **Blocker:** Unsafe disclosure, unpermitted reuse, materially false or
  unsupported content. Withhold it; do not release affected changes unresolved.
- **Major:** Material scope, wording, method, freshness or citation error.
  Correct the canonical record and any affected cross-references, or explicitly
  hold the claim pending evidence.
- **Minor:** Non-material precision or navigation issue. Correct or record why
  it remains.

Use **verified**, **corrected and rechecked**, **contradicted**, **unverified**
(evidence unavailable, inaccessible, insufficient or not inspected), or
**unavailable** (bounded search found no fit-for-purpose measure/source; document
what was searched and what would resolve it). Unverified does not mean false,
and unavailable does not mean zero. Don't convert an access failure into a
claim that no evidence exists. Identify remaining disagreements and unsampled scope.

Fix the JSON, not generated assets; preserve stable IDs and attribution. Reopen
the exact evidence for repairs and trace it to the rendered claim. Run the
maintainer guide's applicable data, build and browser checks and record results
separately from research findings; validators and link checks cannot confirm
claim accuracy. See the [worked audit](../../../docs/prayer-globe-audit-example.md)
for an applied country and city sample.
