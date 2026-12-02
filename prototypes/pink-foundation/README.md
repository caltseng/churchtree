# Pink Foundation concepts

Editable, standalone redesign prototypes for [Pink Foundation](https://pink.foundation/).
These files are not included in the Main Branch production build or navigation.

## Preview

From the repository root, using Node.js 20 or newer:

```powershell
node prototypes\pink-foundation\serve.cjs
```

Open <http://localhost:4173/> for the comparison gallery:

- **Pink Playground:** <http://localhost:4173/playground.html>.
  Audience-led journeys for families, schools, and supporters.
- **Bright Futures:** <http://localhost:4173/futures.html>.
  The expanded source-content redesign: program discovery, the five-petal flower,
  all 12 published clubs, seven dated news articles, locations, photo collection,
  resources, press pages, and contact routes.
- **Explore Pink:** <http://localhost:4173/explore.html#about>.
  Deep-linkable reading pages, including the complete club catalog at `#clubs`,
  archive at `#news`, documents at `#resources`, and press information at `#press`.

The preview uses port 4173, also used by the Main Branch development server.
Run only one on that port. The preview listens on all interfaces; do not expose it
as a production service. Bright Futures links to Pink's existing external Aplos
donation page; it never takes card details or processes a payment. Its newsletter
section does not collect email addresses because the original signup is not working.
The earlier Pink Playground concept retains its explicitly labeled giving/signup demos.

## Edit

Edit the HTML files directly; no dependencies or build step are needed:

| File | Purpose |
| --- | --- |
| `index.html` | Concept comparison and navigation |
| `playground.html` | Audience-led concept |
| `futures.html` | Program-led concept, hero photo list, and flower markup |
| `slideshow.js` | Hero photo navigation, six-second rotation, and pause behavior |
| `concepts.js` | Shared flower/program selection, original concept journeys and dialogs |
| `foundation-content.js` | Expanded page summaries, all clubs/news, dates, source links, documents and individual image provenance |
| `bulgaria-geography.js` | Local public-domain Natural Earth boundaries for the interactive community map |
| `explore.html`, `site-content.js` | Reader routes, directory, search/filters, photo lightbox and full footer |
| `site-content.css` | Expanded homepage, reader and navigation layouts |
| `content-coverage.json` | Source-by-source audit of every published page/post, mapped sections, exclusions and limitations |
| `check-content.cjs` | Coverage, factual qualifier, destination and local-asset checks |
| `concepts.css` | Shared and concept-specific base styling |
| `brand-ia.css` | Original branding and discovery layouts |
| `flower.css` | Interactive five-petal flower |
| `source-content.css` | Photographs, slideshow controls, and attribution styling |

### Add hero photos

The Bright Futures hero rotates through the three original-site photos and two
supplied photos. To add another, place its image here and duplicate a `.hero-slide`
block in `futures.html`. Update its image filename, dimensions, descriptive `alt`,
`data-caption`, and `data-credit`; use `data-source` only when there is a real source URL.
Set the new slide's `aria-hidden` to `true`. Position labels and the photo count
update automatically; initial HTML labels should also reflect the total.
Adjust `--photo-position` on its image if the portrait crop needs a different focal
point, and record its provenance in `content-sources.json`.

The current photo's caption and credit sit below the image, never over faces.
The yellow news note lives separately in the following About section.

Bright Futures uses a tighter mobile hero, three lead news photo cards with compact
secondary rows on desktop, and a lead story plus readable news list on mobile.
Every headline, description and card remains available without text clamping.
Club initials are small decorative badges rather than large placeholder artwork.
Reader headings and spacing are reduced on small screens; original titles stay intact.
Footer groups use native disclosures with the same labels and destinations, keeping
the copyright/source credit visible. These presentation changes do not edit the
content records, photos, verbatims or link destinations.
The footer shares its navigation and social row on wider screens and uses compact
mobile spacing. Footer and related-page links retain 44px touch targets; arrow
line boxes do not add extra row height. Browser checks bound the closed footer's
height, including the 830px-wide reader layout.

Social links use local inline Bootstrap Icons v1.11.3, retaining the original
destinations and accessible names/tooltips. A small BG badge distinguishes the
Bulgarian Facebook account. Keep `social-icons-LICENSE.txt` with these source files;
the same MIT notice is also included in the served JavaScript.

### Community map

The homepage and About page's Bulgaria section share a local SVG map of Tran,
Peshtera, Breznik and Sofia. Select a town by click, tap, Tab or arrow/Home/End
keys to highlight its plotted center and read an existing dated story/description.
Open map links to that town in OpenStreetMap for street-level navigation. There
are no remote tiles, tracking requests or new dependencies. Existing photos and
paragraphs remain unchanged.

Town coordinates in `foundation-content.js` are longitude/latitude pairs from
English Wikipedia's REST summary `coordinates.lon` / `coordinates.lat` fields
for `Tran,_Bulgaria`, `Peshtera`, `Breznik` and `Sofia`, retrieved 1 December 2026.
Only factual coordinates are reused, not Wikipedia article prose. The selected
town's story keeps its original date, and coordinate references are under Info.
These are approximate town centers, not program addresses or a live office directory.

`bulgaria-geography.js` retains the unchanged `geometry` of the `BGR`, `SRB`,
`MKD`, `GRC` and `KOS` features from Natural Earth's
[`ne_50m_admin_0_countries.geojson`, v5.1.2](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson).
Its source URL, original-file SHA-256 and public-domain terms travel with the data.
To reproduce the selection, filter `properties.ADM0_A3` to those five codes and
retain `geometry`, renaming `ADM0_A3` to `properties.code` and `NAME` to
`properties.name`. Rendering uses a north-up equirectangular projection centered
at 23.45°E, with longitude scaled by cos(42.325°), and a latitude span
41.5–43.15°N in a 720×420 viewBox. Labels are offset for 44px, non-overlapping
touch targets; leader lines end at the actual projected coordinates.
The map carries a visible Natural Earth credit; detailed sources and methods are
available under Info. All geography ships locally and survives offline viewing.

Previous/next and arrow/Home/End keys change photos and pause rotation.
Hover temporarily pauses; keyboard focus pauses until Play is chosen.
Rotation also stops while the slideshow is offscreen, the tab is hidden, or a
dialog is open. Reduced-motion users start paused, with no crossfade.

Keep the original logo and primary pink `#CC0066`. Source details are recorded in
`brand-source.json` and `content-sources.json`. Original-site photos, short excerpts,
and reading dialogs link to the original website and credit the publisher/authors.
The two supplied photos are labeled separately; hero captions are editorial copy,
not quotations from the original website.
Original-site notice: Copyright 2021 PINK Foundation. No open license or separate
publication permission is asserted; confirm rights before deploying a public website.

## Source coverage and editorial decisions

The 1 December 2026 audit enumerated **20 published pages and 8 posts**, cross-checked
the WordPress page/post sitemaps and rendered navigation, and inspected the 99-record
public media library. The club catalog is important: its API body is empty, but its
rendered page contains 12 clubs. All 12 are included, not just the four featured
programs. All seven substantive news posts have adapted HTML reading pages; the
eighth is the default WordPress welcome post.

The source-by-source matrix in `content-coverage.json` records actual passage
coverage rather than treating a page title or source link as enough. It also makes
these intentional boundaries reviewable.

The selected Bright Futures site uses reworded copy in the source's narrative
voice, not third-person reports about the website. Pink speaks as we/our; Bob Faber
is named before his first-person founder's account; the three personal news stories
retain their authors and shared we/us voice. Historical press releases retain
their formal reporting voice, dates, roles and distinction between plans and results.
These are edited paraphrases, not verbatim quotations. Explicit quotations,
image credits, document links and factual source locators remain separate.
This treatment covers the homepage, every reader route, club descriptions,
publication descriptions, photo captions and giving/contact copy. The earlier
illustrative Playground study remains a separate concept, not the migrated site.
The flower reads its descriptions from the same content records as the reader.

Keep the public copy focused on Pink, not the migration audit. Unnecessary schedule
and catalog-count warnings are removed. Supporting source limitations and reuse
notes live in keyboard-accessible **Info** disclosures; compact source credits,
historical dates and qualifications essential to interpreting a claim stay nearby.

The club catalog uses category filters without a search box; News and Photos retain
search. Reset focuses Everything when there is no search field. Repeated
"Source: Pink Foundation" links are replaced by one visible original-site credit in
the footer, with precise page/program references retained under **Info**. Photo
credits and original document download links remain attached to their assets.

- Default WordPress Sample Page and Hello world content, lorem-ipsum testimonials,
  and unverified template-like team profiles are not republished as Foundation facts.
- The duplicated Community Service page is identified, not replaced by an invented
  curriculum. The unfinished contact, press and resources destinations remain
  accessible, with missing source material explained.
- Historical event plans, fundraising goals and workforce figures remain dated.
  The 2024 donor goals are not claimed as achieved results. Locations and the
  proposed Pink House are attributed descriptions, not a verified live directory.
- The original 18-page brochure and both existing press PDFs are linked in full.
  The brochure is image-based: `pdftotext` yields only page breaks. It has **not**
  been transcribed or claimed as a passage-read HTML migration.
- Newsletter signup, media contacts, FAQ answers, current schedules and an actual
  Privacy Policy are missing in the source. Do not manufacture them. Original-site
  account registration stays external and is not described as program enrollment.

The 16 added image variants retain their downloaded bytes. Individual source URLs,
dimensions and alt text are in `foundation-content.js`; the complete selected
collection contains 21 images including the existing photos and two supplied ones.
The collection is explicitly an editorial grouping, not a claim that the original
site provided these exact albums. Facebook posts were inaccessible and not imported.

Pink Playground remains the earlier illustrative IA study. Its sample activities
and kits are not official lesson plans; its header links to the expanded redesign.

## Browser checks

`verify.cjs` runs dependency-free Chrome DevTools Protocol checks against the
preview. It covers desktop, narrow portrait, short landscape, mouse hover, touch,
keyboard navigation, dialogs, source links, photos, content routes, filters, and
reduced motion. Run the lightweight content check first:

```powershell
node prototypes\pink-foundation\check-content.cjs
```

For comparison against a freshly fetched audit snapshot, pass
`--source-cache <directory>` containing the original API `pages.json`, `posts.json`
and the 16 downloaded image variants. The local audit cache is intentionally ignored.

Start the preview above, then launch a separate Chromium-based test browser on
debug port 9228. For Microsoft Edge on Windows, from the repository root:

```powershell
$profile = Join-Path (Get-Location) '.tmp\pink-concepts-browser'
& 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' --headless=new --disable-gpu --no-first-run --no-default-browser-check --remote-debugging-port=9228 "--user-data-dir=$profile" about:blank
```

Use an isolated browser profile; do not expose the debugging port externally.
In another terminal:

```powershell
node --experimental-websocket prototypes\pink-foundation\verify.cjs
```

Screenshots and `verification.txt` go to the ignored `.tmp\pink-concepts-check`
directory, or to an explicit output directory passed as the last argument.
Stop the isolated test browser when finished; leave the preview running while editing.
