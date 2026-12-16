# Architecture

GitHub Pages is the only Main Branch website, at `https://main-branch.com/`.
Cloud Run serves the versioned Go content API, not pages or frontend assets.
Node builds, validates and tests the frontend and generated content release;
GitHub Actions publishes the `dist/` Pages artifact alongside the matching
versioned service release. Westminster is statically generated on Pages;
Church History and the Prayer Globe fetch data from Go. No database or login
is required. Application code lives under
[`app/`](../../app/README.md), static content under
[`static/`](../../static/README.md), curated history inputs under
[`history/`](../../history/README.md), and research under
[`research/`](../../research/README.md). Commands are the `scripts` in
[package.json](../../package.json); see [Run and test](../../README.md#run-and-test)
for the loopback preview and the checks that GitHub Actions adds to `npm run ci`.
Release and hosting policy is in [deployment](../deployment.md); the
publication allowlist is in [public-site boundary](../public-site-boundary.md).

## Source map

| Area | Source inputs and implementation |
| --- | --- |
| Home and collection pages | `site.config.json`, `app/templates/`, `app/home/` |
| Church History | `app/templates/church-history.html`, `app/shared/` renderers and controls; graph data in `history/denominations/` ([data model](data-model.md)) |
| Prayer Globe | `app/prayer-globe/` builds the Pages document and separate Go data payload ([data delivery](../prayer-globe.md#data-delivery)) |
| Word Made Fire | `app/templates/word-made-fire.html`, `app/word-made-fire/`; published artwork in `static/assets/` |
| Country histories | Editorial inputs in `history/countries/<country>/`; renderer, validator, tests and runtime assets in `app/country-history/` |
| U.S. denominations | `app/us-denominations/` and `history/us-denominations/` ([route documentation](../../app/us-denominations/README.md)) |
| Westminster readers | Reader code in `app/westminster/`; source texts and proofs in `history/westminster/` |
| Shared shell and theme | `app/scripts/page-shell.cjs`, `app/shared/` (`html-escape.js`, `theme.css`, `theme.js`, `brand.css`) |
| Go content API | `app/cmd/main-branch/` serves versioned Church History profiles, edge details and search, plus Prayer Globe data |
| Generated release artifacts | `app/scripts/build-site.cjs` and page builders create `dist/` (including Westminster readers and the compact Church History graph) and `.tmp/content/` API data. `app/scripts/content-release.cjs` assembles the denomination API release; `app/scripts/backend-context.cjs` stages only the Go build inputs and API data for Cloud Run |
| Release and hosting | `.github/workflows/site.yml` tests the release, deploys the matching Go service revision and publishes the Pages artifact; `app/scripts/build-site.cjs` is the sole denomination bundle generator |

### Graphiti rendering

The build unpacks the vendored Graphiti browser runtime in `app/graphiti/`.
`app/scripts/build-graphiti.cjs` pins one revision for every surface and publishes
the runtime, site adapters, upstream MIT license and notices under
`shared/graphiti/<revision>/`. Builds need no Graphiti downloads or compilation.
To update the archive, check out the intended Graphiti commit and run its
TypeScript compiler (`tsc -p tsconfig.json`, using the version in Graphiti's
manifest). Pack `dist/*.js`, `src/*-browser.css`, `LICENSE` and
`THIRD_PARTY_NOTICES.md` at the root of `app/graphiti/graphiti-<revision>.tgz`.
Replace the previous archive and update the pin together, then rebuild and run
the Graphiti, U.S. denominations and Prayer Globe browser suites.

U.S. affiliation pies use Graphiti by default in both classification lenses
(`app/us-denominations/graphiti-pie.mjs`). National denominators, rounded
overflow, hatched unitemized gaps and unsliced threshold or unavailable values
are preserved, and slice colors match the host's source rows. The full donut hole
is an Up target in drilled views; the host Back control remains available.
Drill-down and detail actions use the host URL and history. Source locators stay in those rows
and disclosures. Focusing a source row outlines its wedge and dims the others,
including repeated-color wedges without callouts; forced colors retain the outline.
Pie modules and styles load only when an affiliation chart needs them, without
delaying attendance, demographic, list or detail views. Asset failures or a
four-second loading timeout render the native pie with a visible status message
(a corrected-link message takes priority). Model errors are not disguised as load failures.

Attendance and demographic comparisons use Graphiti's bar model and browser
renderer on the explicit `[0, 100]` domain. Each record keeps its published text,
independent denominator and row-level source disclosure in the accessible table.
Threshold and withheld values are unplotted, never treated as zero. Static/no-JS
and list views remain text tables. The former HTML bars run only after a bar
module or stylesheet fails to load within four seconds.

Compact lineage uses Graphiti's pure `layoutLineage` API by default, including
the major-family overview, aggregates and collapsed origin-context connections.
Ranks show order, not elapsed time; family lanes and gutter-routed connectors
come from Graphiti. The host retains SVG binding, pan/zoom, keyboard activation
and evidence/drill-down callbacks. The old D3 geometry is used only if the
same-origin Graphiti module fails to load within four seconds. Invalid model
data displays an explicit error instead of silently falling back. Run
`npm run test:graphiti-history` and `npm run test:graphiti-us` for desktop, phone and short
landscape checks and screenshots under `.tmp/browser-check/`.

Timelines, compact lineage and U.S. charts use `app/graphiti/loader.js`
to give each Graphiti module and its required stylesheet one four-second budget
before switching to their fallback.

Church History and the China, Cambodia and Thailand timelines use Graphiti by
default through the shared adapter `app/shared/graphiti-timeline.mjs`, loaded by
`app/shared/timeline-renderer.js`. They show calendar ticks on a pinned axis,
titled lanes (tradition families or country lanes) and compact density; the host
toolbars own zoom, pan, fit and orientation. Church History keeps text upright
in both orientations. Its vertical lane headings wrap only between words.
The country timelines retain their compact, rotated labels in vertical mode.
The adapter maps year precision to Graphiti's calendar, keeps known, ongoing and
unknown endings distinct, and carries actual node and relationship IDs into the
existing detail panels. An asset failure or a four-second loading timeout lazily
loads the former D3 timeline with a visible status message. Model errors are
reported, not disguised as load failures.

Church History defaults to Graphiti's proportional calendar, including at the
existing `?timeline=graphiti` URL. Its lane order follows the standard timeline,
leading with Catholic so the 1054 schism marker is visible on narrow screens.
The early Catholic and Eastern Orthodox markers identify the schism, not
founding dates. At overview, named groups summarize eras without promoting
year-precision records or the schism points to exact-day lifespan bands. Group
previews list the actual members and their dates. At decades, years and months
the horizontal view draws dated cards and lifespan tracks; vertical detail
levels use thin per-tradition tracks with one shared card column. When more
than one tradition lane is in scope, **Traditions** controls the visible tracks.
Phones read detail levels vertically by default; choosing **Horizontal** keeps
that choice and scrolls a
proportional time axis inside the plot. Below a four-year span the months level
adds an **Events** lane of the curated, cited events in scope, with their
original years and a link to their first cited source in each event's details
([event citation links](data-model.md#event-citation-links)).
A body with structural links in scope has a selected story of dated
relationships to ancestors, descendants and contributors. Level changes
preserve date anchors and focus, and use a crossfade in reduced motion.
See the [Graphiti palette mapping](../design-language.md#graph-rendering).
Relationship sentences use the original records and
qualifications, and selecting one opens its endpoints and Evidence without
moving the timeline.
**Reset** fits the date range without changing the calendar orientation.
Choose **Explore relationships** for named, dated relationship cards. The icon
switch and its accessible label come from [Graphiti's presentation contract](https://github.com/caltseng/graphiti/blob/e64839ef0afaf7fc43fda28349892bf72bff9297/docs/architecture/README.md#browser-timeline).
Church History saves `?presentation=relationships` in the URL; switching back
or using **Reveal on timeline** clears that parameter without changing the
remaining query or fragment.
Choose **Graphiti 3D** under **Filters → Timeline renderer**,
or open `?timeline=graphiti-3d`. The 3D assets load on opt-in from the
[pinned Graphiti revision](https://github.com/caltseng/graphiti/tree/e64839ef0afaf7fc43fda28349892bf72bff9297).
These views use the same timeline model and details. Camera movement changes
the view, not dates or relationships. A blocked 3D asset, unavailable WebGL2
or a lost context returns to the previous 2D presentation. **Use Graphiti 2D**
preserves the current date range and selection. **Use the standard timeline**
selects the D3 renderer (`?timeline=legacy`). Both links keep other query
parameters and the fragment.

| Surface | Renderer | Tracked gap |
| --- | --- | --- |
| U.S. families/traditions affiliation pies | Graphiti pie (default) | None. List and evidence views remain HTML |
| Church History relationships and timelines | Graphiti proportional calendar (default), 2D relationship cards and 3D (opt-in), D3 fallback/opt-out | 3D time axis runs left to right |
| China, Cambodia, Thailand proportional timelines | Graphiti timeline (default), D3 only on load failure | None. Era and text modes remain HTML |
| Church History compact lineage, ancestry and major-branch overview | Graphiti lineage layout (default), host SVG interactions | None; prior D3 geometry is a load-failure fallback |
| U.S. attendance and demographic comparisons | Graphiti bars (default) | None; native bars are a load-failure fallback |
| Global-church chooser and historical size-evidence tables | Native HTML/SVG outlines and tables | Navigation and tabular evidence, not graph renderers |
| Prayer Globe | Graphiti canvas, camera, gestures and hit testing; [host controls, search, URLs and palette](../prayer-globe.md#controls-and-links) | [Search and briefings still work without the globe](../prayer-globe.md#when-the-globe-is-unavailable) |

Page-specific builders, validators and tests live in their page's source folder
under `app/`; site-wide tooling lives in `app/scripts/`. Static sources are
under `static/`, history inputs under `history/`, and research under `research/`.
`site.config.json` maps selected source files to their existing public routes;
the allowlist excludes development code and research from `dist/`.

## Country registry

`/global-church/` is the country chooser generated by `app/home/build-home.cjs`
from `site.config.json`'s `countryHistories` registry. The release builder runs one
shared country renderer and validator. After preparing editorial `data.cjs`, adding
a country is one registry entry: card metadata, route, source directory, page description, search example
and last verified event, plus `roster: {"prefix": "H", "count": 54}` with the
country's actual research prefix and count. The shared validator expands this into
IDs numbered from `01` and verifies complete selected/held coverage during builds
and `npm run check`. The registry also publishes the two generated route files;
no per-country validator, builder, template, test or public-file list edits are
needed. Country events are chronology, not denomination lineage, and never enter
the Church History catalog. Research packets stay under `research/countries/`.

## Adding denomination records

Follow the [historical coverage standard](../spec/historical-coverage-standard.md)
and [data model](data-model.md). Record open research questions in
`research/denominations/sets/<set>/notes/`; facts, sources and citations belong
in `history/denominations/` JSON. Sets
are discovered automatically. Run `npm run ci` and review the result at desktop
and mobile sizes.
