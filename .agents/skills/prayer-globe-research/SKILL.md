---
name: prayer-globe-research
description: Research and prepare sourced Prayer Globe country and city briefings for World overview and Christian prayer, preserving evidence, uncertainty, reuse rights, and publication safety for independent audit.
---

# Prayer Globe research

Use to research new or refreshed country and city briefings, not to perform the
independent audit. Read repository `AGENTS.md`, the
[maintainer guide](../../../docs/prayer-globe.md), `app/prayer-globe/places.json`,
`app/prayer-globe/data.cjs`, and relevant existing
`app/prayer-globe/briefings/*.json` before preparing records. Hand work to the
[research audit skill](../prayer-globe-research-audit/SKILL.md) before publication.

## Scope and retrieval

The requested coverage target is the 80 most populous countries and each one's
largest city: 160 profiles. The current checked-in roster and validator cover 40
countries and 40 cities, not that full target. Check the current roster and
selection rule on every assignment; do not pretend missing ranks or profiles
exist, invent cities, or expand the roster as a side effect of briefing research.
Report the gap and hand off any roster expansion separately. For the documented
selection use UN World Urbanization Prospects 2025 mid-year country population
(File 1) and each country's largest File 21 city under the Degree of Urbanisation,
not the capital by default or an assumed municipal or metropolitan boundary.
Retain the roster's qualifications, definitions, ranking and source references.

Record assigned place IDs, country/city pairing, research and as-of dates,
intended scope, exclusions and the actual source-supported periods. Prefer
deterministic authoritative APIs and search over model recall. For LLM-assisted
discovery or structured extraction, default to the lowest-cost capable model;
escalate to a frontier model for difficult source discovery, ambiguous or
conflicting evidence, or nuanced synthesis. The model is not a source.

## Research and evidence

1. **Find place-specific evidence.** Search official statistics, local government,
   public agencies, research institutions, accountable church bodies and credible
   independent reporting as appropriate. Use local-language names, spellings and
   sources where useful. For cities such as Bangkok, seek actual city-specific
   facts and recent developments rather than repackaging national material.
   Record the source's actual jurisdiction and, where a defensible proxy differs
   from the roster city, label its boundary and limitation; never equate it with
   the UN footprint. National figures on a city profile are labelled country
   context, not city estimates.
2. **Read and trace sources.** Open the actual passage, table, question, footnote
   or data record, not just a search result or model summary. For each claim and
   factual premise in a prayer focus, record publisher, title, direct URL, exact
   page/section/row or other locator, access date, publication date, event or
   reference date, geography and the inspected evidence. Attribute allegations
   and institutional self-reports as such. Check independent evidence for
   consequential or disputed claims and identify sources sharing one underlying
   report. Record conflicting evidence and limitations without averaging it away.
3. **Research current developments.** Search a bounded 90-day window ending on
   the research date and record search scope and sources. Verify the event date
   separately from publication or update dates; check later authoritative
   reporting when conditions may have changed. A reliable recent city event
   belongs in a city `current` item with `eventDate`; do not present national
   developments as local events. If none is found, record the bounded search and
   `none-found`, not invented news or an older event relabelled as recent.
4. **Preserve measures.** Attribute the source's exact category, question and
   method: affiliation, Protestant, evangelical, born-again, attendance,
   membership, belief and other measures are not interchangeable. Record
   geography, population and denominator, reference year, fieldwork, uncertainty,
   rounding, thresholds and survey limitations. Never apply national figures to
   a city, adult shares to all ages, or combine incompatible definitions into a
   range or trend. Derive a value only from compatible same-geography, same-year
   inputs and document the operands, formula and uncertainty. Missing, suppressed
   and unavailable values are not zero; record a bounded search and access limits.
5. **Check rights and safety.** Create original attributed summaries, not copied
   passages, tables, graphics or restricted ministry material. Inspect and record
   reuse terms and required notices. The maintainer guide excludes Operation
   World, Joshua Project and Wikipedia as briefing sources; do not republish
   Operation World content without permission. Its official widget is not a
   license to copy its content and may be used only within its allowed scope
   and a separately authorized integration, not as a workaround for the source
   exclusion. Withhold identities, precise locations, links, metadata and
   combinations that could expose vulnerable Christians, converts, house churches
   or small cells. Public availability alone does not make disclosure safe.

## Prepare the briefing

- **World overview** contains neutral context and shared `fact`, `current`,
  `society` and `freedom` items. **Christian prayer** adds `church` items,
  spiritual measures and concise factual `prayerFocus` entries. Do not write a
  prayer or include Bible verses. Independently support and attribute every
  factual premise in a focus, not just its associated summary.
- Follow the maintainer guide's research brief and current validator for item
  counts, categories, required measures, `scope`, recent status and dates. Use
  original concise wording and do not pad missing evidence with boilerplate.
  Separate unavailable measures, unresolved conflicts and inaccessible sources
  from verified claims; state what was searched and what evidence is needed.
- Fit the existing batch schema: `researchedOn`, `coverage`, source IDs with
  titles, publishers, URLs, publication dates and kinds, and profiles with
  `placeId`, sourced context, items, measures, `recent` and `reviewedOn`.
  Reference each claim with the appropriate `sourceId` and precise `locator`.
  Keep stable IDs and use `country-context` only where appropriate. Maintain
  numbered claim-to-source links and bottom-of-profile source notes; keep critical
  geography, date and qualification near the claim. Preserve access dates, terms,
  search logs and claim-level evidence in the research handoff when the canonical
  schema has no dedicated field; do not invent schema fields or hide evidence.
- Keep `researchedOn` as the actual research date; set `reviewedOn` only after a
  complete profile review, never merely for a spot check or rebuild. Report
  supported as-of dates separately and do not imply that old data is current.

## Handoff and publication gate

Deliver the proposed canonical records or a schema-compatible handoff, plus a
claim-to-source evidence register, dated search and access log, reuse decisions,
coverage gaps, conflicts, safety exclusions and unresolved questions. Identify
any schema or roster changes needed as separate work. The researcher's
self-check and validators are not independent review: use the audit skill to
verify every new or changed claim and its presentation before publication, and
hold unsupported, unsafe or unpermitted material. Run applicable checks from the
maintainer guide when canonical briefing data changes; do not edit generated
output.
