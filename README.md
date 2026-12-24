# Main Branch

Main Branch is a growing collection of explorations in Christian living and
learning through history, foundational texts, music and data. The project began
as ChurchTree; GitHub Pages serves the public site at [main-branch.com](https://main-branch.com/). The Go
service on Cloud Run serves the versioned content API, not site pages or assets.
No database or login is required.

## Repository layout

| Path | What to edit there |
| --- | --- |
| [`app/`](app/README.md) | Feature code, builders, and tests grouped by page. HTML templates are in [`app/templates/`](app/templates/), shared browser code and styles in [`app/shared/`](app/shared/), site-wide tooling in [`app/scripts/`](app/scripts/), and the Go API in [`app/cmd/main-branch/`](app/cmd/main-branch/). |
| [`history/`](history/README.md) | Curated inputs for denomination graphs, country chronologies, Westminster readers, and U.S. affiliation data. |
| [`static/`](static/README.md) | Site-owned images, maps, and standalone site sources. The build publishes only selected files. |
| [`research/`](research/README.md) | Source notes, audit packets, and open data gaps; not published site content. |
| [`docs/`](docs/) and [`plans/`](plans/) | Maintainer guides, specifications, and planning documents. |
| [`site.config.json`](site.config.json) | Route mappings, home card registration, and the country-history registry. Public URLs do not mirror the source tree. |

`npm run build` generates the Pages site in `dist/` and Go API data in
`.tmp/content/`. Edit the sources above rather than either generated output.
For page-by-page entry points, country registration, and adding records, see the
[architecture source map](docs/architecture/README.md#source-map).

## What's here

| Page | Route | Current experience |
| --- | --- | --- |
| Home | `/` | Draggable rabbit-trail cards with inline details and direct exploration links |
| Prayer globe | `/prayer-globe/` | Spinning, zoomable globe with sourced briefings on 81 countries and areas and their largest cities, in World overview or Christian prayer mode ([maintainer notes](docs/prayer-globe.md)) |
| Word Made Fire | `/word-made-fire/` | Black-and-orange song catalog, combined Bible-reference/style filters, one shared audio player and Suno source links |
| Church History | `/church-history/` | Vertical and horizontal timelines, search, sourced profiles, ancestry drill-down and successor navigation |
| Church in China | `/china-history/` | Sourced chronology, 635-2024; Era navigator, reading chapters, timelines, search and evidence details |
| U.S. denominations | `/us-denominations/` | Adult affiliation estimates from Pew's 2023-24 Religious Landscape Study; two lenses and sourced detail |
| The global church | `/global-church/` | Country chooser for the available sourced histories |
| Church in Cambodia | `/cambodia-history/` | Sourced chronology, 1555-2025; communities, language, displacement, timelines and text fallback |
| Church in Thailand | `/thailand-history/` | Sourced chronology, 1567-2023; local and cross-border agency, qualified dates and text fallback |
| Church in Bulgaria | `/bulgaria-history/` | Sourced chronology, 343-2024; Slavonic worship, patriarchates and Christian life under changing states |
| Westminster Confession | `/wcf/` | Text-first reader of all 33 chapters / 172 sections, chapter navigation, section links and historical-edition source notes |
| Westminster Standards | `/westminster-standards/` | Shared entry point for the Confession of Faith and both catechisms |
| Westminster Shorter Catechism | `/wsc/` | Complete 107 questions and answers, question links and edition sources |
| Westminster Larger Catechism | `/wlc/` | Complete 196 questions and answers, question links and edition sources |

### [Home](https://main-branch.com/): rabbit trails

![The Prayer globe card opens in place on hover, then closes and moves when dragged by its top edge.](docs/readme-demos/home-rabbit-trails.gif)

*Preview a rabbit-trail card, then drag it to rearrange the board.*

The home card **The global church** opens the country chooser. Existing country
links and fragments remain country-specific.

The homepage is generated from `app/templates/home.html` and `site.config.json`.
Each homepage route in `site.config.json` needs an approved card in
`app/home/home-cards.cjs`, which owns card copy and colors. Illustrations,
inline hover/focus/tap expansion and optional dragging live in
`app/home/rabbit-trails.js` and `app/home/rabbit-trails.css`. Mix and tidy controls
rearrange the board; the random picker opens a card in place. Reduced motion
follows the OS preference. Without JavaScript, the manifest's destinations remain
available as ordinary links.

The site build adds Open Graph, large-card and Apple touch icon metadata to every
published HTML page. Set a route's title, description and `shareImageAlt` in
`site.config.json` (unlisted routes use `static/standalone/sites.json`). Use
`shareSiteName` for an app with its own brand, like Word Made Fire. Put its
1200 × 630 or larger JPEG at `static/assets/link-previews/<id>.jpg`. The
Westminster chapter and question pages inherit their reader's artwork and keep
their own canonical URLs. `node app/scripts/prepare-link-previews.cjs` refreshes
the checked-in artwork using Playwright; the site build itself needs no browser.
The build rejects unregistered pages, incomplete tags and invalid raster assets.
Card expansion takes about 220 ms with no delayed text reveal. Size measurements
are cached between openings and refreshed after viewport/board resizing or font loading.
Run `npm run test:home` after `npm run build` and `npm run build:server`. The
responsive checks include 44 × 44 CSS pixel touch targets, an 11px text floor,
and no Google Fonts requests at 360px. Geometry checks wait for the active CSS
transitions to settle, including replacements; the opening check still measures
the transitions that finish. The suite also runs in `npm test` and the deployment workflow.

### [Prayer Globe](https://main-branch.com/prayer-globe/): country briefings

![The globe rotates and zooms in before the Nigeria link opens a country briefing beside the map.](docs/readme-demos/prayer-globe-briefing.gif)

*Zoom in and select Nigeria from All places to read its briefing.*

### [Church History](https://main-branch.com/church-history/): named lineages

![Play history advances a date marker down the vertical timeline and reveals branches as it passes.](docs/readme-demos/church-history-playback.gif)

*Choose **Classic calendar** in Filters to play history or browse its cited events.*

The history explorer opens on the vertical timeline with traditions and their
named eras. Select a tradition, then an era, or zoom in to see individual
churches with their names and dates fixed beside the chart. Switch between
Vertical and Horizontal in Filters. **Trace ancestry** in a profile narrows the same timeline
to that body and its recorded ancestors (`?ancestry=<id>`); its toolbar chip
returns to the previous view. Dated lines connect predecessors and successors. Profiles open
in a mobile reading sheet or a resizable desktop panel. The Catholic Church's
1054 timeline marker is not a claim that its history began then.

### [Church in China](https://main-branch.com/china-history/): reading chapters

![Later chapter advances the era navigator from the Tang-era Xi'an stele through the next two chapters, changing the selected episode beside it.](docs/readme-demos/china-history-chapters.gif)

*Open Era navigator, then use Later chapter and Earlier chapter to explore the sourced chronology.*

All three country histories open in **Timeline**. **Era navigator** offers
editorial chapters in China and date groups in Cambodia and Thailand; **Text**
lists the full sourced chronology. Open **Info** for scope and evidence limits,
or **Key and lists** for the chart legend and entries.

### Other site details

The **Word Made Fire** home card opens a standalone-feeling black-and-orange
subsite with its own fixed theme. Song links and the Listen and About fragments
work without JavaScript. Filters match confirmed references only. One shared
player streams songs on request without autoplay, with MP3 and Suno fallback links.
Its source is `app/templates/word-made-fire.html`, styles are
`app/word-made-fire/style.css`, and `app/word-made-fire/build.cjs` generates its page.
See [catalog editing and source notes](docs/word-made-fire-catalog.md) to add songs,
correct metadata or update artwork, and the
[video production guide](docs/word-made-fire-video-production.md) for sample-first
music and lyric videos. Published images are precomputed 256px/WebP
derivatives tracked in `static/assets/word-made-fire/optimized/`; home and Word Made Fire
each stay within 150 KB of images before scrolling.

The published Pink homepage uses the same 150 KB initial image budget: it loads
the first slideshow photo and logo, then loads other photos when their slide is
selected or their section enters the viewport.

The reader hosts the historical 1647 English text in Schaff's 1919 edition, with
specified exclusions and spelling conventions; see the [source/licensing memo](research/westminster/content-sources.md).
Research plans and incomplete study notes are not published scholarly commentary.

## Design prototypes

The selected Pink site is published as an unlisted standalone site; see
[publication scope and source provenance](static/standalone/README.md).
It is not part of Main Branch's discovery navigation or search.

The standalone Pink Foundation concepts live on the
[`codex/pink-foundation-prototype`](https://github.com/caltseng/churchtree/tree/codex/pink-foundation-prototype/prototypes/pink-foundation)
branch. They are not part of the Main Branch build.

## Run and test

See [Browser test quarantine](docs/browser-quarantine.md) for advisory checks, flaky-test triage, and re-enable criteria.

Use Node.js 24 or newer, Go 1.24 or newer, and `tar` on `PATH`. From the
repository root, install the locked dependencies and Chromium, then generate
both `dist/` and the Go API payload in `.tmp/content/`:

```sh
npm ci
npx playwright install chromium
npm run build
```

The default clean build does not include TrainYoBrain. Its source, game tests and
builds live in [caltseng/trainyobrain](https://github.com/caltseng/trainyobrain).
To include its games at `/trainyobrain/`, run `npm run trainyobrain:fetch` to download
and verify its newest published build, then `npm run build -- --with-trainyobrain`.
`npm run test:trainyobrain` checks that the page loads, starts each game and keeps
the Main Branch header under each site theme. The header shows no direct game links;
the test checks that Quit and Stats lead back to the lobby. If a newest release fails
the browser gate, deployment rebuilds and checks the previously deployed release instead
(unless pinned to a specific release). `npm run ci` runs the fetch, build and browser check; see
[TrainYoBrain deployment](docs/deployment.md#trainyobrain).

Use the default ports (leave `PORT` unset). In one terminal, start the Go API
on `127.0.0.1:8080`. In PowerShell:

```powershell
$env:LISTEN_HOST = '127.0.0.1'
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:8000'
npm run serve
```

In a POSIX shell, use `LISTEN_HOST=127.0.0.1 ALLOWED_ORIGINS=http://127.0.0.1:8000 npm run serve`.
In a second terminal run `node app/scripts/test-server.cjs`. This loopback-only
preview serves `dist/` at **http://127.0.0.1:8000/** and forwards `/api/v1/`
requests to Go. Open the home page there, then check
`http://127.0.0.1:8000/api/v1/<release>/prayer-globe` for a JSON response, using
the `release` from `.tmp/content/release.json`. Go does not serve the home page.
Rebuild after editing source files; restart Go if its generated data changes.

On a Phalanx Windows host with the approved churchtree environment, skip the
dependency and browser installs and prefix each `npm` or `node` command with
`& "C:\phalanx-muster\envs\churchtree\checks.ps1"` from this checkout. For
example, `& "C:\phalanx-muster\envs\churchtree\checks.ps1" npm run build`.
If the provisioned environment is missing or stale, request a refresh rather
than using another checkout's dependencies.

The full Pages build unpacks one [vendored Graphiti revision](docs/architecture/README.md#graphiti-rendering)
with `tar`. The Prayer Globe uses that same pin, not a second archive.
`node app/prayer-globe/build.cjs` separately generates the
[globe page and API data](docs/prayer-globe.md#data-delivery); `npm run build`
already runs it and assembles the preview.
Cold dependency and browser setup may need network access. No page loads D3 at runtime:
Church History and country timelines use Graphiti.

For the local check sequence using Chromium:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chromium'
$env:CHURCHTREE_TEST_ROOT = 'dist'
npm run ci
```

On macOS/Linux, export those environment variables in your shell.

The README GIFs are [recorded from the public site](docs/readme-demos/README.md)
and live outside the Pages build.

Run `npm run format` after editing JavaScript (`.js`, `.cjs`, or `.mjs`).
`npm run format:check` runs Prettier without writing files and is required by CI.
The formatter targets 120 columns; JavaScript lines must stay within 160 columns
except data literals. Generated bundles and build output are excluded.

`PLAYWRIGHT_MODULE` selects an existing Playwright installation; the local browser
defaults to Microsoft Edge when no channel is selected. Automated browser tests
start their own servers on ephemeral loopback ports.

Full interaction flows run once per shared implementation; other viewports are
layout smokes. Timing comparisons between different test sets are **unmatched**,
not speedups.

[`package.json`](package.json) defines `npm run ci` as a deployment-mode build,
check, `test:backend`, `npm test`, and `test:backend-context` against the staged
deployment inputs. `npm test` builds the Go binary via `pretest` and runs core,
Graphiti, Fire motion and layout, standalone, home, U.S. denominations,
countries, and Prayer Globe. Core runs its non-Fire suites concurrently (up to four lanes by default; override with
`CORE_TEST_LANES`), including separate Explorer interaction and fixture lanes.
`npm run test:desktop` runs both Explorer groups. Core then runs only Word Made
Fire tracking and the default fixture-based browser suite serially, enforcing
its 30-second budget within CI's 110-second core budget. Use `test:graphiti-history`
for timelines and lineage or `test:graphiti-us` for affiliation pies and bars.
`test:fire-real-media` opts into live GCS playback.

The [Pages workflow](.github/workflows/site.yml) uses Node 24 on Ubuntu 24.04
and builds with `npm run build -- --deploy`. It runs the same suites as
`npm run ci` in separate steps, with timing limits for hosted CI.
See [`ci-budget.cjs`](app/scripts/ci-budget.cjs) for those limits
and [user scenarios](docs/user-scenarios.md) for manual checks.

`npm run check` runs `app/scripts/check-doc-links.cjs` after the build. It fails on
missing local Markdown link targets and on missing `#anchors` in the same or another
Markdown file. Anchors follow GitHub heading slugs, including `-1`, `-2` suffixes for
duplicate headings, plus explicit HTML `id` attributes and `name` on `<a>` tags. It reports, without
testing, external links and fragments into non-Markdown files.
`node app/scripts/check-doc-links.cjs --external` is a manual, non-gating live report
that never fails and does not run in CI. It groups unique http(s) URLs as ok,
redirect, not found, blocked (401, 403, 429 or 451), transient (5xx, 408, timeouts
or network errors) or other error. Templates, placeholders, local hosts and other
schemes are listed as not tested, and URL fragments are never checked.

Page builders share `app/scripts/page-shell.cjs` for head metadata, branded headers,
footers, skip links and SHA-256-versioned local asset URLs. Keep the Main Branch
lockup there and page-specific controls in each template. Word Made Fire uses the
shared helpers with its own identity, without the Main Branch lockup.

## Agent tooling

`AGENTS.md` is the shared source for repository working rules. Reusable task
workflows live in [`.agents/skills/`](.agents/skills/) as `<name>/SKILL.md` files
in the open Agent Skills format. Codex and GitHub Copilot can discover them
there; Claude Code follows the pointer in [`AGENTS.md`](AGENTS.md) to read the
matching `SKILL.md` directly.
If Claude Code does not load `AGENTS.md`, ask it to read that file before starting.

Keep shared requirements and project commands in these common files; use
provider-specific configuration only for behavior that actually depends on that
provider. Neither Codex-specific setup nor commands are required for ordinary
repository work. See the
[Codex instructions guide](https://developers.openai.com/codex/guides/agents-md),
[GitHub Copilot agent skills guide](https://docs.github.com/copilot/concepts/customizations/agent-skills),
and [Claude Code project instructions guide](https://code.claude.com/docs/en/memory#agents-md).

## Delivery and hosting

Changes go through **topic branch → pushed PR → required CI → merge → deployment**.
A local commit is not completion: push the relevant work and open/update its PR.
Follow [AGENTS.md](AGENTS.md) and preserve other chats' unrelated working files.

- The active GitHub `main` ruleset requires a PR and the **Build and test** check.
  It blocks force pushes and has no bypass actors.
- PRs are checked but do not publish. Main builds publish only after all checks pass.
- Pages receives `dist/`, including the Globe page and its assets. The matching
  tagged Go revision serves API data for Church History and the Globe. Its
  verified URL appears in the deployment summary.
- On a trusted same-repository PR, its author can submit `/merge` as a PR review
  of type **Comment**, even while CI is running. The request applies only to the
  reviewed commit; Conversation comments do not authorize a merge. GitHub branch
  rules still apply, and drafts and fork PRs are not merged. Set repository
  variable `MAIN_BRANCH_AUTOMERGE=false` to disable these requests.
- GitHub Pages serves `main-branch.com` through GitHub Actions; see the
  [deployment guide](docs/deployment.md#domain-and-dns).
  Fortinet "Newly Registered Domain" blocks are a known issue
  ([#46](https://github.com/caltseng/churchtree/issues/46)); website code cannot
  override a network administrator's policy.

GitHub settings and actual check/deployment results establish live state, not
workflow templates alone. Passing CI, merging and production deployment are distinct.

## Data and historical coverage

History content is grouped under `history/`: denomination graph JSON lives in
`history/denominations/`, country chronologies in `history/countries/`,
Westminster texts in `history/westminster/`, and survey inputs in
`history/us-denominations/`. Research notes and audit packets live separately
under `research/`. The current Church History baseline has 94 nodes across 20
sets. It is **not exhaustive**. Read the
[open data gaps](research/denominations/data-gaps.md) and
[historical coverage standard](docs/spec/historical-coverage-standard.md) before
adding records. Resolved citations do not prove historical accuracy.

Country editorial inputs are in `history/countries/<country>/`; their research
packets and held crosswalks stay outside the public artifact and denomination
catalog. Research packets and gap registers:
[China](research/countries/china/README.md), [Cambodia](research/countries/cambodia/README.md)
and [Thailand](research/countries/thailand/README.md).
These introductory selections are not exhaustive histories or independent
scholarly approval. Contemporary vulnerable rosters and copied media are excluded.
Use the [country research skill](.agents/skills/country-church-history/SKILL.md)
and [independent audit companion](.agents/skills/country-church-history-audit/SKILL.md)
for further research.

## Design language and identity

**Woodland solid** is the side-graft mark, with fixed bark `#9B7555`, leaf
`#6E9D50` and straw `#D6B579` colors. Shared lockups use `app/shared/brand.css` and canonical
SVGs under `static/assets/brand/logos/`. **Site menu → Settings → Appearance** selects
Parchment (default), Slate or Ink across pages. Interface palettes are separate
from logo colors; see the [design-language contract](docs/design-language.md).

## Where to make changes

Add card metadata, build the page and cover its scenario before exposing a new
exploration. Keep ordinary reading/navigation simple and deeper tools optional.

See the [product spec](docs/spec/product-spec.md) for the site's scope.

Tracing the history of beliefs and disagreements is **planned**, not implemented:
[future belief-history plan](plans/belief-history-future.md).
