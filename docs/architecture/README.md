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

See the [navigation, citations and charts plan](navigation-content-charts.md)
for the remaining work and the conditions for starting it.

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
`npm run build` (TypeScript plus the static browser bundle, using the versions
in Graphiti's manifest). Pack `dist/*.js`, `src/*-browser.css`, `LICENSE` and
`THIRD_PARTY_NOTICES.md` at the root of `app/graphiti/graphiti-<revision>.tgz`.
Replace the previous archive and update the pin together, then rebuild and run
the Graphiti, U.S. denominations and Prayer Globe browser suites.

Church History's 2D timeline uses its own historical details sidebar for node,
group and relationship selections, with Graphiti's graph-selection inspector
disabled. Graphiti renders inline event citation markers using the host's
source order. Activating a marker opens the event's numbered evidence at the
matching source. Graphiti's **Key and lists** panel starts closed and includes
dated relationships and entries; choosing one from the list reveals its date on
the chart. The named calendar adds **Era sources** to that panel for the current
tradition or, at overview, all plotted traditions. Numbered links open the cited
evidence without changing the chart's focus or date window. The overview uses
Graphiti's `eraNames: 'full'` to wrap full sourced names rather than abbreviate them.
Named headers draw notes from the same sourced relationship wording used in
**Key and lists** and **Explore relationships**.
Named connectors also print the supplied relationship phrase and destination
on the chart, retaining source context when its header is offscreen. Captions
follow the visible portion of a connector when an endpoint or its midpoint is
offscreen; selection keeps incident captions readable without overlapping.
Clicking or tapping a tradition's trunk body drills into its eras, just like
activating its keyboard-focusable header. A drag from the trunk still pans.
Opening details from the chart itself preserves the date window.
Detail cards use compact symbols for ongoing and
unknown end dates, with full date wording in accessible names and tooltips.
Lifespan lines align with their start cards and display names when the cards
are out of view. Collapsed clusters use one named band instead of individual
member lines. Hover, keyboard focus or tap highlights the corresponding
lifespan and previews its name and dates.
`npm run test:graphiti-history` checks the real-data calendar with classic
scrollbars at four desktop sizes and one phone size. Calendar zoom grows the
tradition lanes along with the time axis without scaling the text; wheel zoom
anchors both axes at the pointer where the scroll and date extents allow it.
Clicking a lane title isolates that tradition: its cards, eras and events, and
Key and lists rows for its entries and their relationships. Eras carry their
source record's lane. An event carries its tradition's lane when all its linked
records share one; cross-tradition and unlinked events use a lane ID matching no
tradition, so any focus hides them and relationship chips remain the only
cross-tradition context. The header's Share timeline
control includes that focus in the `lane` query parameter; removing the focus
chip or pressing Escape restores all lanes and clears the parameter.
Below 360 CSS pixels, Earlier and Later move into Filters so the range,
focus chip and calendar controls still fit in one header row.

#### Graphiti motion

Church History and Prayer Globe set every Graphiti `motion` key explicitly
(`timelineMotion` in `app/church-history/explorer-timeline.js` and `globeMotion`
in `app/prayer-globe/graphiti-globe.mjs`). Both keep entrance, feedback, data
changes, trace, glide and transitions on. Church History also turns on history
playback and the still-going pulse for ongoing entries. Stories, journeys and
network time stay off because ChurchTree has no authored story steps, ordered
place itineraries or network chart yet; the globe leaves the timeline-only keys
off and keeps Graphiti's default automatic rotation, which the host **Automatic rotation**
button controls. Graphiti reduces `full` motion when the operating system
requests reduced motion. The U.S. affiliation pie enables drill transitions but
not entrance animation, animated feedback, data changes or stories. The host
keeps the mounted plot at the same viewport position during direct pie navigation,
even when breadcrumbs and summary content change height. When closing leaf details,
it only scrolls to retained keyboard focus if that control is offscreen. Other Graphiti
charts use Graphiti's defaults.

**Play history** starts playback and opens Graphiti's compact controls over the
plot without resizing it, including in short windows. Keyboard activation moves
focus into those controls and scrolls them into view if needed. The date label
follows the timeline data's precision, and turning on reduced motion pauses
active playback. Opening site search or
Filters closes the chart's Key and lists panel. During drag and release glide,
Graphiti keeps neighbouring spans drawn and updates the range label. Browser
checks wait for the domain to commit after the release momentum settles.

U.S. affiliation pies use Graphiti in both classification lenses
(`app/us-denominations/graphiti-pie.mjs`). National denominators, rounded
overflow, hatched unitemized gaps and unsliced threshold or unavailable values
are preserved, and slice colors match the host's source rows. Graphiti prints names inside
wedges that fit them and numbered callouts for others; the host dims slices,
not their printed labels. The full donut hole
is an Up target in drilled views; the host Back control remains available.
Drill-down and detail actions use the host URL and history. Source locators stay in those rows
and disclosures. Focusing a source row outlines its wedge and dims the others,
including repeated-color wedges without callouts; forced colors retain the outline.
Pie modules and styles load only when an affiliation chart needs them, without
delaying attendance, demographic, list or detail views. Affiliation rows and
their sources remain available if the chart fails.

Attendance and demographic comparisons use Graphiti's bar model and browser
renderer on the explicit `[0, 100]` domain. Each record keeps its published text,
independent denominator and row-level source disclosure in the accessible table.
Threshold and withheld values are unplotted, never treated as zero. Static/no-JS
and list views remain text tables, as does a comparison whose chart fails.

Run
`npm run test:graphiti-history` and `npm run test:graphiti-us` for desktop, phone and short
landscape checks and screenshots under `.tmp/browser-check/`.

Timelines and U.S. charts use `app/graphiti/loader.js`
to load each Graphiti module and its required stylesheet within four seconds.
A load or render failure displays an error with **Retry** instead of switching
renderers.

Church History and the country history timelines use the shared
Graphiti adapter `app/shared/graphiti-timeline.mjs`, loaded by
`app/shared/timeline-renderer.js`. These timelines show calendar ticks on a pinned axis,
titled lanes (tradition families or country lanes) and compact density; the host
toolbars own zoom, pan, fit and orientation. Lane headings and event labels stay
upright in both orientations. Church History's vertical lane headings wrap only
between words.
The adapter maps year precision to Graphiti's calendar, keeps known, ongoing and
unknown endings distinct, and carries actual node and relationship IDs into the
existing detail panels. Search, evidence rows and explicitly selected reading
modes remain available when a graph cannot load. Country pages in Text or Era
view don't fetch Graphiti until Timeline is first opened. Switching away while
it loads leaves the current view in place and reuses the load on return.

Church History defaults to Graphiti's named-lineage proportional calendar,
including at the existing `?timeline=graphiti` URL. At fit, it shows 16
traditions with sourced era bands, not church tracks. Selecting a tradition
fits its eras; selecting an era or zooming closer reveals rows (horizontal)
or columns (vertical), with names, dates, and lineage notes in fixed headers.
Hover highlights related tracks and connectors. Selecting a church opens its
profile in the host's panel or reading sheet. The Catholic lane comes first.
The explorer sets `timeline-layout` on the body and reserves space for controls
in the stage's flex layout. Avoid `:has()` on chart ancestors: each temporary
label Graphiti measures can otherwise trigger a style recalculation across the
chart. `test:graphiti-history` runs against the built data in both orientations,
including 390×844, 1227×870 at 1.5×, and 1440×900. It checks progressive reveal,
the Lutheran merger and later departure, name layout, scrolling and interaction
budgets; it also retains the existing Classic drag and zoom checks.

The early Catholic and Eastern Orthodox markers identify the schism, not
founding dates. In **Filters → Timeline renderer**, **Classic calendar**
(`?calendar=classic`) retains the original timeline, including playback and
cited events. At Classic overview, named groups summarize eras without promoting
year-precision records or the schism points to exact-day lifespan bands. Group
previews list the actual members and their dates. At decades, years and months
the horizontal view draws dated cards and lifespan tracks; vertical detail
levels use thin per-tradition tracks with one shared card column. When more
than one tradition lane is in scope, select a lane label to isolate it; the
**Show all lanes** control in the chart header restores the other tracks.
Phones read detail levels vertically by default; choosing **Horizontal** keeps
that choice and scrolls a proportional time axis inside the plot. Below a
four-year span the months level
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
Structural `split` and `merge` links in Classic use Graphiti's
[split and merger junctions](https://github.com/caltseng/graphiti/blob/4013462710cdcd1c87b763566dd7ed5719a13031/docs/architecture/timeline-levels.md#split-and-merger-junctions):
each wire names its predecessor at the source lane, a split's parent lane
continues past the junction, and every merger predecessor joins the new body.
Named lineage draws solid structural and dashed influence connectors. The
three 1988 ELCA merger links are structural; the 2001 LCMC connector is
dashed because the sources describe organization after an ELCA dispute with
some congregations retaining ELCA affiliation, not an institutional split.
**Reset** fits the date range without changing the calendar orientation.
**Trace ancestry** in a profile drills the same calendar down to that body and
its recorded institutional ancestors: same axis, zoom, cards, routes and controls,
with only their lanes in scope. Influences and unverified claims remain available
in profiles as qualified context and do not add ancestors. Profile relationship
buttons show the same date precision and qualifications as relationship details.
The chart toolbar's ancestry chip returns to the view the
reader came from, and `?ancestry=<id>` restores the drill-down from a shared URL.
Choose **Explore relationships** for named, dated relationship cards. The icon
switch and its accessible label come from [Graphiti's presentation contract](https://github.com/caltseng/graphiti/blob/4013462710cdcd1c87b763566dd7ed5719a13031/docs/architecture/README.md#browser-timeline).
Church History saves `?presentation=relationships` in the URL; switching back
or using **Reveal on timeline** clears that parameter without changing the
remaining query or fragment.
Choose **Graphiti 3D** under **Filters → Timeline renderer**,
or open `?timeline=graphiti-3d`. The 3D assets load on opt-in from the
[pinned Graphiti revision](https://github.com/caltseng/graphiti/tree/5b2d45e85adb134799aed1f600a40f6bc72cc589).
These views use the same timeline model and details. Camera movement changes
the view, not dates or relationships. A blocked 3D asset, unavailable WebGL2
or a lost context displays an error. Readers can retry 3D or explicitly choose
**Use Graphiti 2D**, which preserves the date range, selection, and other URL
parameters and fragment.

| Surface | Renderer | Tracked gap |
| --- | --- | --- |
| U.S. families/traditions affiliation pies | Graphiti pie | List and evidence views remain HTML |
| Church History all-branches overview, tradition filters and timelines | Graphiti named-lineage calendar via `app/shared/graphiti-timeline.mjs` (default), Classic calendar, 2D relationship cards and 3D (opt-in) | Playback and cited event marks are in Classic calendar; 3D time axis runs left to right |
| Church History Trace ancestry | Same Graphiti calendar, filtered to the body and its ancestors (`?ancestry=<id>`) | None |
| China, Cambodia, Thailand proportional timelines | Graphiti timeline via `app/shared/graphiti-timeline.mjs` | Era and text modes remain HTML |
| U.S. attendance and demographic comparisons | Graphiti bars | Values and sources remain in HTML tables |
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
needed.

The build also fails until the entry has two assets:

- **Picker outline:** set `outline` to the Natural Earth `ADM0_A3` code and import
  its geometry, as in [Reproduce or add an outline](../country-outlines.md#reproduce-or-add-an-outline).
  Without it the build stops with `Missing country outline`.
- **Link preview:** set `shareImageAlt` (and optionally `shareTitle`, which
  replaces `title` in shared links), then add a 1200 × 630 or larger JPEG at
  `static/assets/link-previews/<id>.jpg`, as in the
  [link preview notes](../../README.md#home-rabbit-trails). Running
  `node app/scripts/prepare-link-previews.cjs` creates it and also redraws
  `global-church.jpg`, which shows every outline.

Then run `npm run build` and `npm run build:server` before
`npm run test:countries`; see [Focused browser checks](../../README.md#focused-browser-checks).

Country events are chronology, not denomination lineage, and never enter
the Church History catalog. Research packets stay under `research/countries/`.

## Adding denomination records

Follow the [historical coverage standard](../spec/historical-coverage-standard.md)
and [data model](data-model.md). Record open research questions in
`research/denominations/sets/<set>/notes/`; facts, sources and citations belong
in `history/denominations/` JSON. Sets
are discovered automatically. Run `npm run ci` and review the result at desktop
and mobile sizes.
