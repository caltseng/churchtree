# Prayer globe

Route: `/prayer-globe/`. An interactive globe with 160 sourced briefings: the
80 most populous countries and areas and the largest city in each, in two modes:

- **World overview**: place context, interesting facts, dated developments and key
  concerns. No devotional framing.
- **Christian prayer**: the same shared material plus spiritual statistics, church
  conditions and editorial prayer focuses. No written prayers or Bible verses.

The Pages build pins [Graphiti](https://github.com/caltseng/graphiti/tree/d114158331a6fb164e43bad62176d784e809e6d0) for orthographic
projection and selection geometry. ChurchTree still owns canvas styling, controls,
routes and editorial content. Each numbered citation links to
its exact source entry and takes its accessible name from the source title. Publisher
credits and external URLs are listed there; full source locators, measure methodology,
detailed category definitions and supporting notes are grouped at the bottom of each
profile with links back to the claims they support.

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
the renderer sweep caps projected country area and compares hits with legacy away
from borders, including the affected Atlantic view (65 degrees west, 15 degrees north).

## Data delivery

Open [the Globe](https://main-branch.com/prayer-globe/) directly from the Main Branch
homepage. GitHub Pages serves its document, styles and scripts; the browser uses
the same content client as the Church History explorer to fetch geometry, the roster,
briefings and source data from `/api/v1/<release>/prayer-globe` on the matching
tagged Go revision. The Go release does not ship the Globe document or its assets,
and Pages does not ship a fallback dataset.

The browser defaults to Christian prayer. Use `?mode=overview` for World overview
and fragments such as `#nigeria` or `#lagos` for direct links in either mode.
JavaScript is required for the globe, place list and briefings. Without it,
the page explains the limitation and retains the site navigation and basic
source credits. A failed data request displays a retry button rather than stale content.

### Renderer rollback

The page uses Graphiti by default. If its module fails to load or times out, only the canvas
geometry falls back to the legacy renderer; briefings still come from Go. For
an explicit rollback or comparison, use
[`/prayer-globe/?renderer=legacy&mode=overview#lagos`](https://main-branch.com/prayer-globe/?renderer=legacy&mode=overview#lagos).
Before removing the legacy renderer, verify the live Pages build loads the
pinned renderer and matching tagged Go release, and compare country and city
selection, deep links, keyboard controls and touch behavior on both renderers.

## Roster

Rank `LocTypeName = Country/Area` rows by mid-2025 population in UN World
Urbanization Prospects 2025 File 1 (`Total`, column `CH`) and take the first 80.
This is the UN statistical classification, not a determination of sovereignty.
For each selected ISO3 code, take the most populous mid-2025 city in File 21
(`Data`, column `BJ`). Use the UN Degree of Urbanization boundary (contiguous
dense urban area), not the municipal or metropolitan boundary, and never substitute
the capital. Both tables publish populations in thousands; multiply by 1,000 to
store persons. Display File 21's capital flag as a source classification, not a
statement of legal capital status. For example, the workbook flags Abidjan,
while [Côte d’Ivoire lists Yamoussoukro as its capital](https://diplomatie.gouv.ci/informations-utiles/presentation-de-la-c%C3%B4te-d-ivoire).
File 21 coordinates are population-weighted centroids (columns
`J` and `K`). Record the 81st country or area and each city's runner-up to make
the cutoff and city selection checkable. To refresh, download both files from
<https://population.un.org/wup/downloads>, re-rank, and update `app/prayer-globe/places.json`.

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
Rebuilding never changes them. In the browser, a `current` item is labelled recent
only while it is within 90 days of the viewer's date, then it becomes dated
background. Profiles more than 180 days past review are marked "review due".

## Refreshing briefings

1. Give a researcher (human or AI agent with web access) the brief below and a
   batch of place IDs. Model memory is not research: every cited source must be
   opened and must support the claim at the stated geography and date.
2. Use the [Prayer Globe research audit skill](../.agents/skills/prayer-globe-research-audit/SKILL.md)
   to independently verify every new or changed claim before publication. The
   skill also covers scoped spot audits of existing briefings. Set `reviewedOn`
   only after completing a profile review, not after a spot audit.
3. Save it as `app/prayer-globe/briefings/<batch>.json`, run
   `node app/prayer-globe/validate.cjs`, `npm run build` and `npm run test:prayer-globe`.
4. Validation failures are build failures. Never patch around them with placeholder
   or invented content.

Do not use Operation World or Joshua Project content (reuse terms), Wikipedia as final
evidence, or search snippets. There is no scheduled refresh and no visitor-triggered
AI call.

### Research brief

The v1 briefings (researched 10 December 2026) used this brief, with a 90-day recent
window ending on the research date:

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

## Attribution

- United Nations, DESA, Population Division (2025). World Urbanization Prospects:
  The 2025 Revision. CC BY 3.0 IGO.
- Natural Earth, Admin 0 Countries 1:110m, v5.1.2. Public domain.
- Briefing sources are cited beside each claim and listed per profile.
- Full source locators and supporting measure notes are grouped at the bottom of
  each profile; inline publisher links and numbered references preserve claim-level
  attribution and navigation.
