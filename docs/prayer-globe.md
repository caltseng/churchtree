# Prayer globe

Route: `/prayer-globe/`. An interactive globe with 162 sourced briefings: the
80 most populous countries and areas, plus Bulgaria, and the largest city in
each. Briefings have two modes:

- **World overview**: place context, interesting facts, dated developments and key
  concerns. No devotional framing.
- **Christian prayer**: the same shared material plus spiritual statistics, church
  conditions and editorial prayer focuses. No written prayers or Bible verses.

## Controls and links

The site owns the mode and search toolbar, place list, URL state, briefings,
[semantic palette](design-language.md#graph-rendering) and visible map buttons.
The [pinned Graphiti runtime](architecture/README.md#graphiti-rendering) supplies
the orthographic canvas, camera, hit testing, drag, wheel, pinch and keyboard
controls. The site adapter maps hits to places, adds padding to city taps and
wires the buttons to the Graphiti camera. The globe stays in view while the
place list or selected briefing scrolls in its pane. **Info** opens the globe
key, source credits, and selection and coverage notes in a dialog without
changing the mode, selected place, or camera. Choosing a place from the
coverage table closes Info and focuses that place's briefing.

Wheel and pinch zoom around the current camera center, up to 4×. Opening a
place from search or the list makes it the camera focus, zooming to at least
1.3× for a country or 3× for a city without zooming out. Picking a covered
country or a city marker opens its briefing without recentering; an uncovered
country is reported as having no briefing. **Reset view** restores the starting
position and zoom and stops rotation without closing the briefing. Reduced motion
disables automatic rotation and makes camera flights immediate; manual controls
still work.

The default mode is Christian prayer. Use `?mode=overview` for World overview
and place fragments such as `#nigeria` or `#lagos` in either mode. A section or
citation fragment also opens its parent briefing. Try
[Lagos in World overview](https://main-branch.com/prayer-globe/?mode=overview#lagos).
Each numbered citation points to its exact source entry and takes its accessible
name from the source title. The entry links to the publisher; supporting notes
and precise locators link back to the claims they support.
Prayer priorities begin with the request, thanksgiving or need; their context
link and numbered source references follow it, rather than a linked title
introducing the request.

See the [Globe scenarios](user-scenarios.md#scenarios) for search, camera,
citations and recovery checks.

### Motion

The globe sets Graphiti's motion options explicitly (`globeMotion` in
`app/prayer-globe/graphiti-globe.mjs`): entrance, pick feedback, data changes,
trace, camera glide and transitions are on. Journeys and stories stay off because
the roster has no ordered itineraries or story steps, and playback, still-going
and network time apply only to other chart types. Automatic rotation keeps
Graphiti's default, so the host **Automatic rotation** button remains its only control. See
[Graphiti motion](architecture/README.md#graphiti-motion).

## Files

| File                                                 | Role                                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `app/prayer-globe/places.json`                       | Roster: countries, largest cities, UN codes, coordinates, aliases and the selection rule                                             |
| `app/prayer-globe/world-110m.json`                   | Natural Earth 1:110m Admin 0 v5.1.2 boundaries, reduced (public domain)                                                              |
| `app/prayer-globe/briefings/*.json`                  | Researched batches: sources, profiles, measures, items, coverage notes                                                               |
| `app/prayer-globe/data.cjs`                          | Loader and validator (`node app/prayer-globe/validate.cjs`)                                                                          |
| `app/prayer-globe/model.js`                          | Shared freshness, formatting, search and URL-state rules                                                                             |
| `app/prayer-globe/build.cjs`, `render.js`           | Build the Pages document and Go JSON payload; render the fetched briefings, directory and source details in the browser              |
| `app/prayer-globe/test-data.cjs`, `test-browser.cjs` | `npm run test:prayer-globe`                                                                                                          |

The reduced boundaries trim a self-crossing spur in Sudan at its intersection and
remove a zero-area out-and-back segment in Belgium. The data test checks every ring;
the Graphiti sweep caps projected country area and checks that the affected Atlantic
view (65 degrees west, 15 degrees north) is still water.

## Data delivery

Open [the Globe](https://main-branch.com/prayer-globe/) directly from the Main Branch
homepage. GitHub Pages serves its document, styles and scripts; the browser uses
the same content client as the Church History explorer to fetch geometry, the roster,
briefings and source data from `/api/v1/<release>/prayer-globe` on the matching
tagged Go revision. The Go release does not ship the Globe document or its assets,
and Pages does not ship a fallback dataset.

If the page points to a retired release, **Reload page** loads the current page
without losing the mode, place, or citation in the address. For a temporary
content failure, **Retry** requests the same release without reloading the page.

The service prepares the gzip payload and both representation ETags at startup.
The browser mounts only the selected briefing, using an in-memory fragment index
to resolve deep links without rendering the other briefings.

JavaScript is required for the globe, place list and briefings. Without it,
the page explains the limitation and retains site navigation and basic source
credits. If the combined globe and briefing data fails to load, **Retry** fetches
it again and retains the requested mode and link. There is no stale dataset or
separate briefing request.

### When the globe is unavailable

Graphiti is the only globe renderer. A delayed module keeps the loading status
and can still mount; there is no application timeout for the import. Once Go
data arrives, search, both modes, the place list and direct links work while the
canvas is loading. If the import or mount fails, the page reports that the globe
is unavailable and keeps the map controls hidden, but leaves those briefing
tools usable. **Retry** is for the data load, not a renderer fallback.

## Roster

Rank `LocTypeName = Country/Area` rows by mid-2025 population in UN World
Urbanization Prospects 2025 File 1 (`Total`, column `CH`) and take the first 80.
This is the UN statistical classification, not a determination of sovereignty.
List any additional country IDs in `selection.exceptions` and keep their true
UN population ranks. Bulgaria is the first such addition (rank 110).
For each selected ISO3 code, take the most populous mid-2025 city in File 21
(`Data`, column `BJ`). Use the UN Degree of Urbanization boundary (contiguous
dense urban area), not the municipal or metropolitan boundary, and never substitute
the capital. Both tables publish populations in thousands; multiply by 1,000 to
store persons. Display File 21's capital flag as a source classification, not a
statement of legal capital status. For example, the workbook flags Abidjan,
while [Côte d’Ivoire lists Yamoussoukro as its capital](https://diplomatie.gouv.ci/informations-utiles/presentation-de-la-c%C3%B4te-d-ivoire).
File 21 coordinates are population-weighted centroids (columns
`J` and `K`). Record the first country or area below the population cutoff and each
city's runner-up to make the cutoff and city selection checkable. To refresh,
download both files from <https://population.un.org/wup/downloads>, re-rank,
and update `app/prayer-globe/places.json`. If the roster grows, add the new
briefings and update the cutoff and published counts; tests read the roster
from the data.

## Data model

Shared facts and their citations exist once. Each briefing item has a `category`:

| Category  | Shown in         | Purpose                                              |
| --------- | ---------------- | ---------------------------------------------------- |
| `fact`    | Both modes       | Distinctive, interesting place fact                  |
| `current` | Both modes       | Dated development (`eventDate` required)             |
| `society` | Both modes       | Civic, environmental, social or humanitarian concern |
| `freedom` | Both modes       | Neutral human-rights or religious-freedom reporting  |
| `church`  | Christian prayer | Condition of Christians and churches                 |

Every item also carries a `prayerFocus`, shown only in Christian prayer mode. The validator rejects devotional framing such as "pray for" or "prayer focus" in
shared titles, summaries and context (factual phrases such as "prayer meetings" are
allowed), and rejects anything that looks like a Bible-verse reference.

Measures (`christian`, `protestant`, `evangelical`, `born-again`,
`pentecostal-charismatic`, `catholic`, `orthodox`) keep the publisher's definition,
denominator, geography, reference year, source locator and uncertainty. Status is
`reported`, `derived` (requires a written derivation from same-geography,
same-year inputs) or `unavailable` (requires a note on what was searched; never
zero). Country figures appear on city pages only inside a labelled "Country context"
disclosure.

## Freshness

Each batch has a fixed `researchedOn` date and each profile a `reviewedOn` date.
Rebuilding never changes them. Both modes show one "Updated" note per briefing,
using the latest research, review or Christian-only research date. In the
browser, a `current` item is labelled recent only while it is within 90 days of
the viewer's date, then it becomes dated background. Profiles more than 180 days
past review are marked "review due".

A Christian-only refresh uses optional `christianResearch.researchedOn` and a
short `note` on each affected profile. The scope note remains in the Christian
section. This refresh covers church context and prayer priorities, not unchanged
census measures, shared news or the whole profile. Source `accessedOn` records retrieval;
`published` and reference periods retain their actual dates. Optional source
`reuse` records `termsUrl` and the factual-summary/permission `basis` in the
linked supporting notes.

## Refreshing briefings

1. Use the [Prayer Globe research skill](../.agents/skills/prayer-globe-research/SKILL.md)
   and a manifest of country/city pairs from the current roster. Begin with the
   full Operation World profile, its calendar days and deeper **More** themes,
   then verify original synthesis against local church bodies, locally led
   ministries, seminaries, Bible societies and local-language sources where
   feasible. Model memory and search snippets are not research.
2. Use the [Prayer Globe research audit skill](../.agents/skills/prayer-globe-research-audit/SKILL.md)
   to independently verify every new or changed claim before publication. The
   skill also covers scoped spot audits of existing briefings. Set `reviewedOn`
   only after completing a profile review, not after a spot audit.
3. Save it as `app/prayer-globe/briefings/<batch>.json`, run
   `node app/prayer-globe/validate.cjs`, `npm run build` and `npm run test:prayer-globe`.
4. Validation failures are build failures. Never patch around them with placeholder
   or invented content.

Operation World is for discovery, **not an imported dataset or public briefing
source**: its [terms](https://operationworld.org/terms/) restrict online
republication and its [FAQ](https://operationworld.org/what-we-do/faq/) explains
the update limits. Treat 2010/2015 and undated figures or project descriptions
as leads: verify, explicitly date, or omit. Do not copy or closely paraphrase its
prose/outline, import unlabeled statistics or assume that attribution grants
permission. Public claims cite independently checked evidence. The validator
continues to exclude OW and Joshua Project as public sources and Wikipedia as
final evidence. There is no scheduled refresh or visitor-triggered AI call.

Keep safe claim-level evidence, source access/rights decisions, OW discovery
URLs, safety exclusions and exact refresh coverage in
`app/prayer-globe/research/`. These registers are not included in the Go briefing
payload. Do not advance whole-profile review dates during a church-only refresh
or claim that access failures establish an absence of evidence.

See the [Bulgaria and Sofia evidence register](../app/prayer-globe/research/2026-12-22-bulgaria-sofia.json)
for the source rows and reporting boundaries for this addition.

### Research brief

The initial briefings used a 90-day recent window ending on their research date.
Retain the following shared-data and measurement safeguards during refreshes:

> Research factual, cited briefings for each assigned place. Write original summaries;
> do not write prayers or quote Bible verses. For each profile provide: a neutral
> 1-3 sentence context summary; 5-7 items including at least one interesting `fact`,
> at least two `church` items (church vitality, discipleship, leadership, evangelism,
> Scripture access, conditions of Christians and congregations, strengths as well as
> hardships), a dated `current` item when reliable reporting exists inside the window
> (otherwise state that none was found; never relabel older news), and `society` or
> `freedom` concerns. Keep shared titles and summaries neutral; put devotional
> framing only in `prayerFocus`. Attempt Christian and evangelical or born-again
> measures for every country and city-level measures for every city, keeping
> Christian, Protestant, evangelical, Pentecostal/charismatic and born again
> distinct and attributed to the publisher's classification. Never apply an adult
> survey share to a whole population or a national share to a city. Present
> ranges only for comparable estimates of the same measure; report differently
> defined measures separately with attribution. Prefer census and statistics offices,
> Pew Research Center, U.S. State Department and USCIRF reports, Open Doors
> (attributed), academic work, credible news and accountable church bodies for their
> own work. Never identify converts, house churches or vulnerable believers. Record a
> precise locator for every citation.

Use the [shared country prayer research method](https://github.com/caltseng/life-skills/blob/main/.agents/skills/country-prayer-sheet/references/research-method.md)
for local specificity, including the country-name-swap check. For Prayer Globe,
three or four church items can fit the existing 4–9 item schema without imposing
a quota. Do not fill the church section with ancient history, census definitions
or legal caveats in place of church life. Keep useful measure definitions and
religious-freedom qualifications in their proper sections.

Attribute institutional reports without generalizing nationally; use
`country-context` for national material on city pages. Distinguish affiliation,
evangelical share and gospel-access classifications.
Respect local agency, dignity and religious freedom. Do not publish identifying
underground-church details to make a profile more specific. Public copy stays
concise and free of internal AI/model/retrieval notes.

### Point-first authoring

Lead factual context with the meaningful fact and prayer priorities with the
actual request, thanksgiving or concrete need. Avoid research-report scaffolding
such as "The Bible Society describes...", "According to..." or "The source
reports/prioritizes...", including in later sentences. Sources are references,
not the point. Organizations may still be genuine subjects of local ministry
or prayer, for example "Pray for MVT students and supervisors...".

Place compact reference links after the supported point. Keep full publisher
details, dates, locators and secondary research narration in the linked reference
area. Preserve legally required attribution and material qualifications beside
the claim: historical/undated evidence, allegations, uncertainty, geographic
scope and an institution's own account must not become unqualified present-day
or nationwide facts. Concise trailing attribution can retain those distinctions
without opening with a source's act of reporting.

An editorial-only pass is not a new research pull. Check wording against the
existing evidence and reopen sources when meaning is unclear, rather than
unnecessarily repeating the completed research. Preserve all source records,
locators, IDs, measures, dates and city `country-context` labels. Do not advance
research, review or access dates; historical research/audit registers remain
snapshots of the passages they checked. Report the exact editorial coverage,
preservation checks and any necessary attribution-led exceptions separately.

### December 2026 Christian-content refresh

The 15 December refresh covers the Christian sections of all 80 country/area
and 80 city profiles. It adapts the research/content approach from
[life-skills' country prayer sheet framework](https://github.com/caltseng/life-skills/blob/e8efa5c51c342676cd4f1cc41a4b0b4698594b22/.agents/skills/country-prayer-sheet/SKILL.md),
not its print layout. Church items and their prayer priorities were revisited;
shared context, news, statistical measures, original batch dates and whole-profile
review dates were preserved.

| UN country ranks and paired cities | Research register | Independent claim audit |
| --- | --- | --- |
| 1–20 | [Evidence and gaps](../app/prayer-globe/research/2026-12-15-ranks-01-20.json) | [Audit and repairs](../app/prayer-globe/research/2026-12-15-audit-ranks-01-20.json) |
| 21–40 | [Evidence and gaps](../app/prayer-globe/research/2026-12-15-ranks-21-40.json) | [Audit and repairs](../app/prayer-globe/research/2026-12-15-audit-ranks-21-40.json) |
| 41–60 | [Evidence and gaps](../app/prayer-globe/research/2026-12-15-ranks-41-60.json) | [Audit and repairs](../app/prayer-globe/research/2026-12-15-audit-ranks-41-60.json) |
| 61–80 | [Evidence and gaps](../app/prayer-globe/research/2026-12-15-ranks-61-80.json) | [Audit and repairs](../app/prayer-globe/research/2026-12-15-audit-ranks-61-80.json) |

City profiles retain explicit national context where local evidence was
insufficient or unsafe to publish: 19 have national-only church items, 50 mix
local and national items, and 11 have local-only items. These are church-item
scopes, not claims that city-level religious statistics became available.
Many sources are undated institutional
self-reports, not independent measurements of present national conditions.
Inaccessible sources and intentionally withheld details are documented, not
silently treated as current evidence or zero Christian activity. The registers
and audits describe the changed-claim scope; they do not certify every inherited
claim or a new census/news pull.

### Point-first editorial follow-up

The follow-up to the refresh reviewed all 160 profiles and 993 items against
the supported wording at `c3719d22aac7192fed501567628d427e8a860b8a`.
It rewrote 108 context summaries and 848 items (83 titles, 844 summaries and
two prayer-focus fields). All 993 prayer priorities now render the request
before their context and source links; most already had request-first wording.

This was an editorial pass, not another research pull. Source objects and claim
locators, all dates, measures, IDs, categories, geographic scopes and Christian
research notes were compared and preserved exactly. The historical registers
above retain the wording of their audited snapshots. The 19 national-only,
50 mixed and 11 local-only city church-item scopes are unchanged.

Unnecessary source-narration openings were rewritten. Actor-led statements
remain where an attributed statement or disagreement is itself the fact, such
as conversion-law debates, competing explanations of attacks, the Kinshasa
procession dispute and US litigation allegations. These are not independent
findings or a consensus; attribution and material historical, self-report and
coverage qualifications remain explicit.

## Attribution

- United Nations, DESA, Population Division (2025). World Urbanization Prospects:
  The 2025 Revision. CC BY 3.0 IGO.
- Natural Earth, Admin 0 Countries 1:110m, v5.1.2. Public domain.
- Briefing sources are cited beside each claim and listed per profile.
- Full source locators and supporting measure notes are grouped at the bottom of
  each profile; inline publisher links and numbered references preserve claim-level
  attribution and navigation.
