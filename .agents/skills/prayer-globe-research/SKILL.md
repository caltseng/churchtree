---
name: prayer-globe-research
description: Research and refresh Prayer Globe country and city briefings using Operation World for discovery and checked local Christian sources for original, country-specific church context and mission priorities.
---

# Prayer Globe research

Read `AGENTS.md`, the [maintainer guide](../../../docs/prayer-globe.md),
`app/prayer-globe/places.json`, the validator and the assigned canonical briefings.
Use the [audit skill](../prayer-globe-research-audit/SKILL.md) before publication.
This is an interactive country/city briefing, not a printable prayer sheet: do
not import PDF layout, photograph requirements or one-page constraints.

## Establish coverage and dates

Use the checked-in roster and its selection rule, not an assumed list of capitals.
It currently contains 80 countries and areas and each one's largest UN urban
centre: 160 profiles. Do not expand or silently narrow the roster. Record the
candidate revision, exact assigned country/city IDs, retrieval date, evidence
reference periods, exclusions and unresolved gaps before claiming coverage.

For a Christian-content refresh, preserve batch `researchedOn`, profile
`reviewedOn`, shared news, measures and their dates unless actually re-researched.
Use `christianResearch.researchedOn` and a short public scope/limitation `note`
for a completed review of the church items and their prayer priorities only.
This date is not a new measurement date or a whole-profile review. An access
failure or rebuild is not a completed review.

## Start with Operation World, then listen locally

1. Find and read the full [Operation World](https://operationworld.org/) country
   profile, its associated prayer-calendar days and all deeper **More** themes,
   not only the daily paragraph or statistics. Record the actual URLs inspected.
   If unavailable, record the failure and continue useful local research.
2. Read OW's [FAQ](https://operationworld.org/what-we-do/faq/) and
   [terms](https://operationworld.org/terms/). Its evangelical perspective is a
   source perspective, not a neutral description of all Christians. Material
   attributed to the 2010/2015 books or lacking a reference date is historical
   background and a discovery lead, not current statistics or project status.
   Verify independently, explicitly date, or omit old claims. Never guess labels
   for isolated percentages when extraction loses the original labels.
3. Use those leads to investigate local Christian voices: church bodies,
   locally led ministries, seminaries, Bible societies and local-language
   sources where feasible. Open the actual passages; search snippets, model
   output, link availability and institutional names alone are not evidence.
   Attribute institutional self-reports and limit them to that institution's
   work. Seek independent corroboration for sensitive or sweeping claims.
4. Use official statistics, research and credible reporting for demographic,
   civic and humanitarian context. Prefer deterministic authoritative APIs and
   search; for assisted discovery/extraction use the lowest-cost capable model,
   escalating for difficult discovery, conflicts or nuanced synthesis. Model
   choice never replaces passage verification.

OW is a **discovery source**, not a licensed briefing feed. Do not import its
prose, translations, graphics, tables, statistics or a close paraphrase of its
selected points/order into public records without appropriate permission.
Write independently from checked local/primary evidence, citing that evidence.
Keep OW discovery URLs and original brief theme notes in the research register,
not the runtime source list. The public-source exclusions for OW, Joshua Project
and Wikipedia remain enforced; do not remove the validator as a workaround.

## Research the realities behind the priorities

Investigate these areas without forcing a fixed category quota:

- **Church life and renewal:** traditions, local strengths, congregational life,
  discipleship, worship, interchurch cooperation and evidenced challenges.
- **Local leadership:** theological education, mentoring, lay and bi-vocational
  formation, students and partnerships led by local Christians.
- **Gospel and Scripture access:** verified language distinctions, translation
  and engagement, accessible formats, literacy and locally meaningful witness.
  Verify project status before asserting that a translation remains unfinished.
- **Community and service:** local strengths and concerns, families, livelihoods,
  displaced people and how Christian institutions serve their neighbours.

Give substantive space to several distinct Christian/mission priorities, not
generic humanitarian items plus one interchangeable church focus. A compact
church summary can explain the religious setting without numerical claims.
Connect each factual premise to a precise source locator. Turn the evidence into
a specific editorial focus: the community or institution, opportunity/challenge,
and concrete prayer priority. Do not write prayers or Bible verses.

Apply the **country-name-swap check**: if changing the country name leaves most
of the Christian content equally applicable anywhere, research and rewrite.
Institution names are not decorative specificity; explain the relevant work
and why its particular setting matters. Include gratitude, agency and service,
not only hardship. Respect dignity and religious freedom; never frame an entire
religion or ethnicity as an enemy or repeat derogatory generalizations.

## Keep geography, definitions and time honest

- Research city-specific church life where safe, rather than relabelling a
  national profile. National material on city pages must use `country-context`
  and explicitly retain its geography. Do not imply a ministry operates in the
  city without evidence. A city data gap is not zero or nationwide absence.
- Distinguish Christian affiliation, Protestant, evangelical, born-again,
  Pentecostal/charismatic, attendance and gospel-access/unreached classifications.
  Preserve source definitions, population, denominator, geography and period.
  Never infer one from another, combine incompatible definitions into a range,
  or multiply an adult or national share by the city's all-ages population.
- Derivations need matched geography/year/denominator, inputs, formula, precision
  and uncertainty. Preserve thresholds and suppressed/missing values.
- For a full-profile refresh, research a bounded 90-day news window, check actual
  event dates and superseding reporting, and retain `none-found` with its bounded
  search explanation when appropriate. Do not reset this window during a
  Christian-only refresh or relabel old events as recent.
- Source `published` is its actual publication date or `null`, never retrieval.
  Record `accessedOn` separately. Treat undated institutional pages as undated,
  not proof that every programme or headcount is current.

## Write the point first, references afterward

Lead factual context with the meaningful fact, and each `prayerFocus` with the
actual request, thanksgiving or concrete need. Do not narrate the research with
openings such as "The Bible Society describes...", "According to..." or
"The source reports/prioritizes..."; check later sentences too. Sources support
the point, not the other way round. Local organizations can be genuine subjects:
"Pray for MVT students and supervisors..." names the people being prayed for,
not merely the provenance.

Keep compact reference links after the supported point. Put publisher names,
full source details, dates, locators and nonessential research narration in the
linked reference area. Preserve required attribution and material qualifications
beside the claim: historical/undated status, allegations, uncertainty, geographic
scope and the limits of an institution's own account must not disappear or turn
into independently established national facts. A short trailing attribution can
preserve that distinction without a source-first opening.

For an editorial-only rewrite, compare with the existing supported meaning and
evidence; do not redo the completed research unnecessarily or advance any
research, review, access or reference date. Preserve the roster, stable IDs,
source records and locators, measurements and `country-context` scope. Historical
research/audit registers remain snapshots of the wording they checked. Record
the editorial coverage, preservation checks and any necessary attribution-led
exceptions separately, without calling the rewrite a new repull.

## Rights, safety and evidence handoff

Inspect the applicable reuse terms and record their URL, permission basis and
required notices. Original attributed summaries of facts are not permission to
copy a publisher's expression or assets. Retain legally required attribution.
Withhold names, exact locations, source links and combinations that could expose
vulnerable people, converts, house churches or small cells. Public availability
is not safety clearance; use safe aggregate context or document a gap.

Edit canonical `app/prayer-globe/briefings/*.json`, not generated output. Keep
stable place/item/source IDs and the existing schema, modes, Go delivery and
fallback behaviour. Keep shared context and `fact`, `current`, `society` and
`freedom` items neutral; church items, measures and editorial `prayerFocus` are
Christian-only. Preserve source numbering and linked bottom-of-profile locators.
Keep critical date/geography qualifications beside claims; supporting detail
belongs in the accessible research disclosure.

Persist a safe evidence register under `app/prayer-globe/research/`, separate
from the runtime batches. Include the exact manifest and revision; discovery and
access log; source title/publisher/direct URL, publication/reference/access dates
and exact passages/locators; claim and factual prayer-premise mapping, geographic
scope and disposition; rights decisions, safety exclusions and unresolved gaps.
Do not commit scraped copyrighted full text, sensitive records or internal model
notes. The register is a reproducible handoff, not a substitute for public citations.

Reopen exact evidence after drafting and hand the changed claims to independent
audit. Hold unsupported, unsafe or unpermitted claims. A validator cannot verify
history, ministry activity or national representativeness. Run applicable data,
build and browser checks, inspect actual rendered country and city copy in both
modes, and follow the repository's PR and deployment route. Report exact refreshed
coverage, exclusions and actual publication state; never call a partial refresh
whole-roster research or an open PR a production deployment.
