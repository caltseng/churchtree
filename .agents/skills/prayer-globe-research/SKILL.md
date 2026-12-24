---
name: prayer-globe-research
description: Research and refresh Prayer Globe country and city briefings using Operation World for discovery and checked local Christian sources for original, country-specific church context and mission priorities.
---

# Prayer Globe research

Follow the shared
[country prayer research method](https://github.com/caltseng/life-skills/blob/main/.agents/skills/country-prayer-sheet/references/research-method.md)
for Operation World discovery and caveats, local Christian voices, the realities
to research, the country-name-swap check, dating/definition rules, prayer-first
writing and OW rights. This skill adds only Prayer Globe rules.

Read `AGENTS.md`, the [maintainer guide](../../../docs/prayer-globe.md),
`app/prayer-globe/places.json`, the validator and the assigned canonical briefings.
Use the [audit skill](../prayer-globe-research-audit/SKILL.md) before publication.
This is an interactive briefing, not a printable sheet: ignore PDF layout,
photograph and one-page constraints, and write editorial `prayerFocus` text,
not prayers or Bible verses.

## Coverage and dates

Use the checked-in roster and its `selection` rules, not an assumed list of
capitals. Derive current coverage by counting `countries` and `cities` in
`places.json`; do not expand or silently narrow it. Record the candidate revision,
exact assigned country/city IDs, retrieval date, evidence reference periods,
exclusions and unresolved gaps before claiming coverage.

For a Christian-content refresh, preserve batch `researchedOn`, profile
`reviewedOn`, shared news, measures and their dates unless actually re-researched.
Record `christianResearch.researchedOn` and a short reader-facing scope/limitation
`note` for a completed review of the church items and prayer priorities only; it
is not a measurement date or whole-profile review. An access failure or rebuild is
not a completed review.

Public copy shows one plain update date. Research, check and review stamps, extra
dates, method notes and review-status disclaimers are internal process records:
keep them in data or the research register, not on the page. Keep citations and
limitations that change how readers use the content, phrased for them. The
Christian scope note and the overdue "review due" marker are reader-facing, not stamps.

For assisted discovery/extraction, prefer deterministic authoritative APIs and
search, then the lowest-cost capable model, escalating for difficult discovery,
conflicts or nuanced synthesis. Model choice never replaces passage verification.

## Sources in records

OW is a discovery source, not a licensed briefing feed. Keep OW discovery URLs
and brief theme notes in the research register, not the runtime source list.
Public citations point to checked local/primary evidence. The public-source
exclusions for OW, Joshua Project and Wikipedia remain enforced; do not remove
the validator as a workaround.

## Geography and time

- Research city-specific church life where safe rather than relabelling a
  national profile. National material on city pages uses `country-context` and
  keeps its geography. Rely on the visible **Country context** tag instead of
  adding city-activity verification disclaimers. Keep limitations that change
  how readers interpret a claim, such as figures that apply nationally rather
  than to the city. Do not imply a ministry operates in the city without
  evidence. A city data gap is not zero or nationwide absence.
- Never combine incompatible definitions into a range or multiply an adult or
  national share by a city's all-ages population. Derivations need matched
  geography/year/denominator, inputs, formula, precision and uncertainty;
  preserve thresholds and suppressed/missing values.
- For a full-profile refresh, research a bounded 90-day news window, check event
  dates and superseding reporting, and keep `none-found` with its bounded search
  explanation when appropriate. Do not reset this window during a Christian-only
  refresh or relabel old events as recent.
- Source `published` is the actual publication date or `null`, never retrieval;
  record `accessedOn` separately. Undated institutional pages stay undated.

## Editorial-only rewrites

Compare with the existing supported meaning and evidence; do not redo completed
research or advance any research, review, access or reference date. Preserve the
roster, stable IDs, source records and locators, measurements and
`country-context` scope. Historical registers remain snapshots of the wording
they checked. Record editorial coverage, preservation checks and any
attribution-led exceptions separately, without calling the rewrite a repull.

## Rights, safety and evidence handoff

Record each applicable reuse term's URL, permission basis and required notices;
retain legally required attribution. For every publisher, original attributed
summaries of facts are not permission to copy its expression or assets. Withhold
names, exact locations, source links and combinations that could expose vulnerable
people, converts, house churches or small cells. Public availability is not safety
clearance; use safe aggregate context or document a gap. Never frame an entire
religion or ethnicity as an enemy or repeat derogatory generalizations.

Edit canonical `app/prayer-globe/briefings/*.json`, not generated output. Keep
stable place/item/source IDs and the existing schema, modes, Go delivery and
fallback behaviour. Keep shared context and `fact`, `current`, `society` and
`freedom` items neutral; church items, measures and `prayerFocus` are
Christian-only. Lead factual context with the fact, not the source, in every
sentence. Preserve source numbering and linked bottom-of-profile locators.
Keep critical date/geography qualifications beside claims; supporting detail
belongs in the accessible research disclosure.

Persist a safe evidence register under `app/prayer-globe/research/`, separate from
runtime batches: exact manifest and revision; discovery and access log; source
title/publisher/direct URL, publication/reference/access dates and exact
passages/locators; claim and prayer-premise mapping, geographic scope and
disposition; rights decisions, safety exclusions and unresolved gaps. Do not
commit scraped copyrighted full text, sensitive records or internal model notes.

Reopen exact evidence after drafting and hand changed claims to independent audit.
Hold unsupported, unsafe or unpermitted claims; a validator cannot verify history,
ministry activity or national representativeness. Run applicable data, build and
browser checks, inspect rendered country and city copy in both modes, and follow
the repository's PR and deployment route. Report exact refreshed coverage,
exclusions and actual publication state; never call a partial refresh
whole-roster research or an open PR a production deployment.
