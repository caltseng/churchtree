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
  Program-led discovery, a five-petal flower explorer, and a filterable story library.

The preview uses port 4173, also used by the Main Branch development server.
Run only one on that port. The preview listens on all interfaces; do not expose it
as a production service. Donation and newsletter interactions are demonstrations:
they do not take payments, submit forms, or store personal information.

## Edit

Edit the HTML files directly; no dependencies or build step are needed:

| File | Purpose |
| --- | --- |
| `index.html` | Concept comparison and navigation |
| `playground.html` | Audience-led concept |
| `futures.html` | Program-led concept, hero photo list, and flower markup |
| `slideshow.js` | Hero photo navigation, six-second rotation, and pause behavior |
| `concepts.js` | Program/story copy, journeys, dialogs, and demo interactions |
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

Sample activities and remaining illustrative pieces are labeled. The original
Community Service page repeats Socialization content, so its prototype description
remains illustrative with a linked caveat. Do not treat demo activities as official
lesson plans or publish fabricated outcomes.

## Browser checks

`verify.cjs` runs dependency-free Chrome DevTools Protocol checks against the
preview. It covers desktop, narrow portrait, short landscape, mouse hover, touch,
keyboard navigation, dialogs, source links, photos, and reduced motion.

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
