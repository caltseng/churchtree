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
[package.json](../../package.json); `npm run ci` runs everything CI runs.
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

### Church History timeline pilot

The standard renderer remains the default. On a pilot-enabled build, open
`/church-history/?timeline=graphiti` to opt in and use **Use the standard timeline**
to roll back without losing other query parameters or the fragment. The existing
Church History filters, search and historical evidence panel still use the same
Go API. Compact lineage and country histories do not use Graphiti.

The Pages build sets `CHURCHTREE_GRAPHITI_PILOT=true` with Node.js 24 and compiles
the allowlisted timeline modules from the exact Graphiti commit pinned in
`app/scripts/build-graphiti.cjs`. Only same-origin browser assets and the upstream
MIT license and notices are published under `shared/graphiti/`. No upstream demo,
test data, runtime service, or dependency is shipped. To reproduce locally, use
Node.js 24, set that environment variable, and run `npm run build`, then
`npm run build:server` and `node app/scripts/test-graphiti.cjs` with Playwright.
For build-level rollback, unset the variable and rebuild. Local builds without
the flag remain available without downloading Graphiti.

The pilot maps published year precision to Graphiti's calendar, keeps known,
ongoing and unknown endings distinct, and carries actual node and relationship
IDs into the existing detail panel. Groups and aggregate routes have a local
inspector and a keyboard-accessible catalogue; they are not historical bodies.
After the gated Pages deploy, smoke-test the opt-in URL and rollback against the
live site: inspect a sourced denomination and relationship, switch orientations,
zoom by keyboard and touch, and verify detail navigation in narrow portrait and
short landscape. Keep the standard renderer until live adoption and remaining
real-device and assistive-technology checks are verified.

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
