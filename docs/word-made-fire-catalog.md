# Word Made Fire catalog

## Source and coverage

The local snapshot is the public [Bible playlist by caltseng on Suno](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706),
retrieved in the signed-out Browser on **2026-11-28T22:02:43.065Z**: the playlist
header and actual DOM both contained **13 songs**, with 13 song links and 13
public style labels. Each record's ID identifies its precise `/song/ID` source.
Style labels are copied from the playlist, not musical classifications inferred here.
No lyrics, audio files or account data are copied.

The owner's selected text treatment is Georgia italic, regular 400 weight, for
all three words in the subsite header, hero and footer branding. The unchanged
flame/sound-wave image is a compact 72px desktop/48px mobile logo in a fixed top
header. The header's filter icon opens the existing 66-book picker, reference and
style filters; Escape and outside interaction close it without resetting selection.
The redundant navigation, Browse songs action and visible Find a song heading
are omitted. Luke 24:32 is styled inline with the italic quote. The selected lead
is "Ancient words. Fresh fire." with a warm italic serif first phrase and bold
orange second phrase, followed by "Bible verses with a sound for today."

Against the prior 12-record snapshot, 11 IDs and titles remain unchanged.
Two IDs were added: [My Grace is Sufficient (Golden-Poppy)](https://suno.com/song/5068350d-0b33-43e5-9b1b-88154420d61d)
(K-pop) and [Shepherd (Extended)](https://suno.com/song/2ff7e852-3ff0-45a6-a8ac-5e8ee726c12a)
(dance-pop). [Grace Is Sufficient](https://suno.com/song/4a019807-6b29-4d11-b538-14dbf7d36d23)
(previously EDM) is absent from this playlist, not asserted deleted from Suno.
The different Grace UUID is a replacement in this inventory, not an inferred
same-ID rename. No same-ID title changes were observed. Source/embed URLs are
derived as `https://suno.com/song/UUID` and `https://suno.com/embed/UUID`; this refresh
verifies the public song links, not current playback availability.
Public style label text is preserved, including its casing, rather than inferred
from the owner's original musical inspiration.

All 13 cards carry the associated passages and public style labels. Internal
`requestId` and `mappingEvidence` retain the **owner-request associations**, not
verified recording text or translations. Jeremiah 29:7 now matches the reference
filter because the owner's unique Jeremiah request specifies it; Jeremiah 29:11
still does not. All 13 had style labels at retrieval; the editable model still supports unknown references/styles.
The snapshot is not exhaustive beyond that playlist/date and does not sync automatically.
The public page omits provenance bookkeeping, snapshot walkthroughs, the request
appendix and per-card translation caveats. A single bottom NIV note accurately
distinguishes requested passages from independently verified recording wording.
The full 15-request production brief, including all three unmatched Colossians
variants, remains unchanged in the internal catalog. No lyrics/license claim is added.

## Owner edits

### Book search definitions

`word-made-fire/books.js` is the single source for the 66 canonical book names,
tile abbreviations and legacy search aliases. Tiles, whole-catalog counts and
reference search use these definitions. Every tile abbreviation matches the same
songs as its full name, including numbered books, optional periods and chapter/
verse ranges. `validate.cjs` keeps owner-brief and mapping validation build-only;
the public catalog model contains no production-brief fields. One document
pointerdown listener closes the filter panel and outside-card details.

### Song artwork

On **2026-11-29T21:08:03.782Z**, the signed-out approved playlist DOM contained
13 matching song links and 13 loaded 100px artwork thumbnails. Each thumbnail
was paired with its own song UUID and title, not inferred from a neighboring row.
The corresponding public `/song/UUID` pages then supplied their actual
`https://cdn2.suno.ai/image_large_UUID.jpeg` image preloads; all 13 returned
usable JPEGs at **2026-11-29T21:08:27Z**. The two Shepherd recordings have distinct
source images. No source-art gap was found in this catalog.

Each song's `artwork` stores that exact source URL, UTC retrieval time and
SHA-256. `assets/word-made-fire/UUID.jpeg` preserves the original source bytes
without generation, recompression or substitution. These are the owner's
Word Made Fire/Suno covers imported from the approved playlist; this is not
a claim of a general Suno artwork license. The title link credits and opens
that precise Suno song; the image label names the song and Suno.

The builder validates exact UUID correspondence and verifies the local bytes
against provenance before publishing a `?v=SHA256` image URL. Update the
source image and digest together only after rechecking that song's actual
metadata. Builds and ordinary browser CI use local original JPEGs and do not
depend on Suno availability. A genuinely missing source must use `artwork: null`
with explicit `artworkGap` evidence; only then is the existing branded fallback
retained with visible "Suno artwork unavailable" copy. Missing local files,
wrong-track URLs and digest mismatches fail the build rather than silently
substituting a cover. The catalog/reference snapshot date above is unchanged:
this retrieval verified artwork, not lyrics or recording translations.

The 15 owner requests and shared production brief are retained in `data.cjs`,
separately from public songs. `requestSource` identifies the owner's brief relayed
on 2026-11-28; `requests` preserves passage, requested translation, musical
inspiration, descriptors and suggested title. No full Scripture/lyric text or
audio is included. The three Colossians requests remain distinct records:
1:15-20 NIV, 1:15-20 ESV and 1:15-18 NKJV. Suggested titles are not invented songs.
Twelve distinct requests are mapped to 13 current recordings, using the owner's
supplied list and unique title/passage correspondence rather than requiring exact
suggested-title equality. `requestId` and `mappingEvidence` preserve that evidence.
A mapped NIV request does **not** establish a recording's edition.
The three Colossians variants remain unmatched: no corresponding current public
track was present, so no IDs or translation assignments were invented.
Both Shepherd tracks correspond to the unique Ezekiel 34:15-16 request.
The new Grace title uniquely corresponds to 2 Corinthians 12:9; its verified
K-pop label differs from the preserved original progressive-house request.

| Public title | Owner-requested passage |
| --- | --- |
| Death Swallowed Up | 1 Corinthians 15:54-57 |
| Heart of Flesh | Ezekiel 11:19-20 |
| James One Twenty-Seven | James 1:27 |
| James One, Two Through Four | James 1:2-4 |
| Jeremiah 29 | Jeremiah 29:7 |
| I Am Making Everything New | Revelation 21:3-5 |
| Joshua Three, Five | Joshua 3:5 |
| Shepherd with Justice; Shepherd (Extended) | Ezekiel 34:15-16 |
| Sow in Peace | James 3:16-18 |
| I Will Be Their Possession | Ezekiel 44:28 |
| Glory of God | 1 Corinthians 10:31 |
| My Grace is Sufficient (Golden-Poppy) | 2 Corinthians 12:9 |

Validation rejects ambiguous passage-only mappings (including Colossians variants).
New mappings need unique owner-request correspondence or verified explicit evidence;
never assign a guessed ID or a recording translation from a requested translation.

Edit `word-made-fire/data.cjs`, then rebuild. Add a record with its actual Suno UUID,
verified title, `references`, `styles` and `embed`.
Use `references: []` and `styles: []` for unconfirmed fields. Never fill gaps with guesses.
Each reference has `book` (full name), `chapter` (positive integer), `start` and
`end` (inclusive positive verse numbers). For a chapter-only reference set both
`start` and `end` to `null`. Multiple references and styles are supported.
Keep verification provenance in the input comments and these notes when correcting
metadata; update `verifiedOn` and UTC `verifiedAt` after checking the public source.
Generated `dist/` pages are rebuilt and inspected, but remain ignored under
repository conventions; commit the source inputs and builder, not the bundles.

Use `embed: 'suno'` for the optional hosted player, or `embed: null` for links only.
The builder derives listening/embedding URLs from the validated UUID; do not
paste HTML, scripts, iframe code or arbitrary URLs into the input.
Build-time validation rejects malformed IDs, source URLs, references and duplicate IDs.
New styles automatically appear in the select. No integration or scheduler is needed.
Full book names work; the current aliases are Jas/Jas./Jms/Jam, Jer and Josh.
Reference matching respects exact chapters and overlapping verse ranges.

The book filter uses the owner's supplied 66 names in canonical order, grouped
as 39 Old Testament and 27 New Testament books, including **Song of Solomon**.
Each book is a native single-select radio tile with a recognizable abbreviated
label, its full name as the accessible name and tooltip, and a whole-catalog
count. All 66 books remain visible when the header filter panel is open, but
zero-song books are described as "no songs" and natively disabled. Other filters
never change this whole-catalog disabled state. Closing the panel removes its
tiles from keyboard focus and the accessibility tree without resetting selection.
The responsive grid keeps 44px targets and clearly highlights the selected tile.
Tab enters the selected choice; arrow keys skip disabled books in canonical order.
All clears only the book selection; the reset icon
(accessible name and tooltip "Clear filters") resets all three filters.
Counts are computed from actual `songs` references, not the separate requests;
each song counts once per book even when it has multiple references in that book.
The counts describe the whole catalog, not results after other filters.
Book selection combines with the reference and style filters; Clear filters
resets all three. Unknown references remain visible under All books.
Filtering retains the existing card and player elements for songs still visible;
filtering a song out closes its player as before.

The page builder gives `catalog.js`, `controller.js`, `style.css`, `scene.js`,
`motion.js` and the selected `warm-pages.png` background deterministic
SHA-256 query versions derived from each file's published bytes. Changed content
gets a new URL; unchanged content keeps its URL across rebuilds. This is scoped
to Word Made Fire and prevents new filter HTML from executing older unversioned
assets still in a returning visitor's cache. No cache clearing is needed.

## Streaming and fallback

On 2026-11-28 Suno's hosted
[Death Swallowed Up embed](https://suno.com/embed/a6d81126-f152-4f1b-b696-98999dac5cb4)
exposed a real play control and streaming audio without login. The actual cross-origin
iframe is checked separately using the browser test's opt-in live mode; iframe load
alone is not playback evidence. The restricted iframe streamed successfully in
installed Microsoft Edge: media was initially paused at zero, then advanced after
the play control was pressed. Other attempts in Edge and provisioned headless
Chromium returned media error 4 (unsupported source); playback is therefore
not claimed as consistently available across browsers or provider responses.
Direct links remain the fallback when Suno cannot play an embedded stream.
The latest matched signed-out Edge comparison on 2026-11-28 returned media
error 4 and Suno's `/api/forbidden` media source for both the former 240px
iframe and compact 150px iframe; the direct embed also failed in that comparison.
Earlier direct-embed probes advanced past one second. Thus current iframe
play/pause-through-disclosure could not be confirmed against the live provider.
The opt-in live test reports that failure, not a fabricated pass; structural
iframe identity/control preservation and unavailable-provider fallback pass
locally. No provider denial, authentication or origin restriction was bypassed.
The selected sleeve's live Edge probe on 2026-11-28 also preserved the actual
Suno iframe identity and visibility through pointer, focus, Details, Escape and
reduced motion with zero provider reloads and no autoplay. Suno returned HTTP 401
and media error 4 after its own Play gesture; advancing playback remained
unavailable. This is a provider limitation, not a passing playback test.
The full-tile probe on 2026-11-29 UTC confirmed the same actual iframe identity,
visibility, zero reloads and no autoplay through tile hover, focus, Details,
Escape and reduced motion. After Suno's own play gesture it again returned
HTTP 401 and media error 4 (paused, time 0, ready state 0). Actual advancing
playback could not be verified; the real provider controls and title-link
fallback remain available without a fabricated player or playback state.
Loading the iframe does not autoplay; playback
requires pressing Suno's play control. Close player or filtering a playing card
out removes its iframe and stops playback.

**Capability gap:** no verified supported Suno parent-page control/event API was
found. The compact Play gesture opens the real iframe but cannot forward its click
to Suno, observe media failures, or confirm play/pause/end across origins.
It is explicitly a two-gesture fallback, not claimed one-click playback.
No artificial playing state, message-based guess, cross-origin bypass, autoplay
permission, generated audio or decorative "playing" flame has been introduced.
Playback-linked flame/ember ambience remains unavailable until a supported,
verified state connection exists. There are no playback animation/polling loops; reduced motion uses the same
non-animated disclosure. Independent decorative hero motion is described below.

## Selected native artwork motion

Background B uses the selected original warm-pages raster (SHA-256
`2e5558a13f2b8151cb54ffbf7913b106cead35d35cfbae1a0201c2359f02cb6c`),
published by the owner's explicit selection for this page. It now covers the full
masthead with deliberate responsive cropping and a dark readability overlay,
rather than a separate 3:1 banner. A 60x30 WebGL texture mesh
locally ripples the original illuminated page surfaces around their fold; the
left 43% and outside edges stay fixed. Original-color light and original-ember
crops accompany that deformation, not replace it with pan/zoom or overlay-only motion.

Logo B uses the unchanged existing 1254px mark, normalized to the original 1280px
motion coordinate system for extraction. Connected-component raster
extraction separates only its four original orange sound waves. The flame,
position, size, colors and surrounding original pixels remain in an untouched base.
Each 5.6s cycle has two 1.2s outward-and-return wave pulses, separated by 0.3s at
rest, followed by 2.9s at rest. Both peaks travel 68 original pixels outward.
This is decorative paired motion, not a claimed Suno playback indicator.
The owner selected looping motion without the visible pause/replay controls.
Offscreen background scenes and hidden tabs freeze; the docked logo remains visible
while browsing songs. Reduced motion uses original static images and cannot be overridden; initial
reduced-motion loads do not allocate graphics contexts. No JavaScript, unavailable
WebGL and graphics-context loss retain static artwork; graphics failures are logged
and reported beside the hero copy. The original mark and Luke 24:32 tagline,
catalog filters and actual Suno iframe lifecycle remain unchanged.

The selected Soundwave field replaces the decorative vinyl with twelve scalable
CSS bars, behind each song's own verified Suno cover and scrollable liner notes. Only
visible tiles animate; hidden tabs pause them and reduced motion is static.
Each genuine cover still slides aside to reveal notes. There is no per-track
invented artwork or playback-linked effect. The animated cover
fills the complete production tile, not an internal metadata strip. The title
links directly to the real song source; an integrated play-icon button opens
the real Suno player. Title, Details and player controls remain above the moving
background without moving or being covered.
Hover anywhere on the tile or focus any tile control to reveal it; Enter/click/touch on Details pins or closes
it. Escape closes and returns metadata focus to Details; tapping outside closes.
Keyboard users can focus and scroll long notes. Reduced motion shows the same
notes immediately, without slide, rotation or any other transform.
Disclosure changes neither card dimensions nor iframe identity. A one-shot
15-second loading timeout offers Retry/Source without claiming a detected media
failure; iframe load reports only that playback cannot be observed.

The frame has only scripts, same-origin and popup sandbox permissions, with
`encrypted-media` delegated (not autoplay), no referrer, and a narrowly validated
`https://suno.com/embed/UUID` source. No global security headers are weakened.
Suno controls its player, availability and privacy; future browser/provider changes
can break playback. Every card retains a direct `/song/UUID` listening link and the
playlist link remains available. Set an affected song's `embed` to `null` rather
than replacing a failed embed with a fake player.

## Checks

Renderer buffers track displayed cover dimensions and device scale, capped at
the supplied background's native 2172x724 resolution. The original wave layers
are cropped and pre-scaled for the compact logo instead of compositing five
1280px surfaces every frame. Background drawing is capped at 30fps; the logo's
clock retains its original paired rhythm. Resize work and unchanged DOM updates
are kept out of the drawing loop.

Private headless-Edge measurements retained 180 RAF intervals per viewport at
1440x900/DPR1.5 and 390x844/DPR2. Under matched pre-compaction geometry, mean
intervals improved from 58.98/50.09ms to 31.95/22.13ms. Later 27.13/20.74ms
samples used owner-compacted geometry and added wave tiles, so are not matched
baseline comparisons. These are local observations, not a universal 60fps pass.
Direct hardware-accelerated Browser isolation at 800x824/DPR1.5 measured 30.00ms
mean with background motion, 16.94ms with background drawing disabled, and
16.67ms with all drawing disabled (120 samples each). The background path remains
a meaningful cost; the owner chose to ship this layout now, with further
background-render optimization as follow-up rather than claiming it solved.

`scripts/test-fire-motion.cjs` (included in `test:features`) compares every
original flame pixel and its antialiased edges in the cached base at 57 phases per cycle, independently
extracting the flame from the original image rather than trusting the renderer's
mask. It measures two original-amplitude wave peaks at display scale, the inter-pulse gap and final rest,
and samples a complete actual RAF cycle on desktop and mobile. Mesh-only page
changes are measured with light and particles disabled and the dark region must
remain pixel-identical. Four viewport sizes, reduced-motion freeze, offscreen background freeze,
reduced motion, no JavaScript, no WebGL and context loss are covered.
`scripts/test-fire-visibility.cjs` uses the repository-standard platform-aware
Playwright launcher for full Chromium, then activates unmanaged native tabs over
CDP (no Playwright page-focus emulation or background-throttling overrides),
verifying hidden-tab clock and canvas-pixel freeze and resumed motion without
mocking document visibility. `FIRE_MOTION_URL` runs the same checks against the
deployed page; `FIRE_MOTION_EVIDENCE` selects an external evidence directory.

`npm run build`, `npm run check` and `npm run test:features` cover source validation,
combined filters, reference ranges, unknown metadata, reset/empty state, safe URLs,
keyboard/mobile/home journeys, nested paths and no-JavaScript listening links.
For the real provider playback check, set `FIRE_LIVE_SUNO=1` before
`npm run test:features`. This opt-in check needs public network access; ordinary
CI does not depend on third-party availability. It records advancing playback
timestamps and a player screenshot under `.tmp/browser-check/`.
`scripts/test-fire-cache.cjs` (also in `test:features`) first caches legacy
book-ignoring executable responses and a marked stylesheet for 600 seconds,
reproduces James being ignored while EDM still filters, then loads current HTML
in the same browser context without clearing the HTTP cache. It verifies fresh
content-matched asset URLs, all 66 canonical choices/counts, James (3), Ezekiel (4),
Joshua (1), disabled Genesis (0), combined filters and Clear filters restoring all 13 songs. These
legacy responses reconstruct the previous filter behavior, not a verbatim
historical asset snapshot; the normal browser suite preserves branding,
sleeve/player identity and the single footer NIV note.
The browser checks measure bounded idle card height (at most 350px for the first tile),
every track's exact source-image URL, original-byte digest, track-specific label and
successful full-tile artwork load on desktop and mobile,
44px touch targets, stable iframe identity across pointer, focus, Details, Escape,
outside close and reduced motion, including an actual touch-enabled context,
full-tile cover dimensions and corner/title hover and focus, the bounded cover
slide/vinyl quarter-turn and scrollable, wrapping notes,
safe fallback/error copy and resistance to unverified playback messages. Live
mode checks real provider play/pause and advancing time while toggling details;
it does not turn privileged test inspection into a runtime API claim.
Previous matched measurements on the former 12-record set in Edge: idle cards were 204px
high versus a 244px baseline mean (256px at 320px width), a 17-20% reduction.
These are historical compact-card measurements, not a matched measurement of the
refreshed 13-track full-tile sleeve set. The current sleeve retains four columns at
1440px. Revealing it does not change tile dimensions.
