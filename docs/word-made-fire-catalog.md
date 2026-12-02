# Word Made Fire catalog editing

Edit `word-made-fire/data.cjs`, not generated pages or bundles. For creating
lyrics and style prompts, use the [Word Made Fire skill](../.github/skills/word-made-fire/SKILL.md).

## Add or correct a recording

1. Check the actual public recording and the approved
   [Bible playlist](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706).
   Record the exact Suno UUID, title and public style labels. A replacement UUID
   is a different inventory entry, not a same-ID rename; absence from the playlist
   does not establish deletion from Suno. The catalog is a local snapshot, not an
   automatic sync.
   Detailed `mappingEvidence` remains editorial provenance; listening notes use
   plain passage/recording qualifications rather than exposing intake terminology.
2. Update the song's `references` and `styles` only from confirmed evidence.
   Use empty arrays for unknown values. References use the full canonical `book`
   name, positive `chapter`, and inclusive positive verse `start`/`end`; use
   `null` for both verse bounds for a chapter-only reference. Multiple passages
   and styles are supported. Book names, abbreviations and search aliases belong
   in `word-made-fire/books.js`.
3. Keep the owner production brief and `requests` separate from public `songs`.
   Preserve `requestId` and `mappingEvidence` for a supported association.
   A request's translation or musical inspiration does not verify the recording's
   wording, edition or public genre. Ambiguous passage-only mappings require
   explicit evidence; do not invent tracks for unmatched requests.
4. Update verification comments, `verifiedOn` and UTC `verifiedAt` after checking
   the source. Keep precise song links and correction evidence in the editorial
   input. Do not copy lyrics, Scripture text, audio or account data into the catalog.
5. Preserve the immutable source-export receipt in `word-made-fire/playback.json` and keep
   its UUIDs, titles and associated references in exact correspondence with the
   editorial songs. Separately record reviewed, actually published delivery
   bytes in `word-made-fire/delivery.json`. The builder validates both one-to-one
   inventories and derives Suno source and content-versioned GCS playback URLs
   from each UUID and delivery SHA-256. Do not add audio bytes,
   credentials, iframe markup or arbitrary playback URLs. The historical `embed`
   flags are retained only as rollback metadata; the direct player ignores them.
   The build never fetches the remote manifest.

## Source artwork

Check that recording's actual public metadata rather than guessing from a nearby
playlist row. For the owner's approved covers, save the original source JPEG
bytes at `assets/word-made-fire/UUID.jpeg`; set `artwork` to the exact source URL,
UTC retrieval time and SHA-256. Update the file and digest together. Do not
generate, recompress or substitute artwork, or infer a general Suno artwork license.
The source title link provides the recording's credit.
For Suno's asset-ID (`image_large_ast_...`) URLs, also record `sourceSongUrl`
as the exact song page whose public metadata identifies that image. Validation
requires this association rather than treating an asset ID as a song UUID.

The builder checks UUID correspondence and local bytes before publishing
content-versioned image URLs. Builds use local originals, not live Suno requests.
If source artwork is genuinely unavailable, use `artwork: null` with explicit
`artworkGap` evidence. Only that documented gap permits the branded fallback and
visible "Suno artwork unavailable" label; missing files and digest mismatches fail.

On 2026-12-02, only **Take Up Your Cross**
(`f65f0acc-6ee1-4070-b582-b0b10f24f531`) and **Tomorrow's Wonders**
(`f814a483-a16c-4887-a2a4-94ab11e40ed2`) received replacement covers.
Their exact-song public metadata confirmed the source URLs recorded in
`data.cjs`; the downloaded originals were hash-checked and visually inspected
as distinct sunrise/footpath scenes without crosses. Original sizes are
132,863 and 165,142 bytes, respectively. All other 12 covers, including
Glory of God's anchor, remain unchanged. This updates artwork only, not song
titles, recording identities, audio, lyrics or rights determinations.

After updating originals and provenance, run
`node scripts/prepare-fire-images.cjs` through the provisioned checks environment.
Commit the resulting optimized covers and `optimized/manifest.json` with the
originals. The existing builder derives local content-versioned URLs for both
cards and the shared player's thumbnail; no live image service is needed.

## Rebuild and inspect

Run `npm run build`, `npm run check`, `npm run test:fire` and
`npm run test:fire-motion`. The added Emberline/mobile checks run separately
with their own 30-second CI gate; the original Fire 30-second and core
110-second limits and all behavioral checks remain in place. These different
suite scopes are not comparable to the earlier combined-suite timings.
Inspect the generated
`dist/word-made-fire/` page at desktop and mobile sizes, including keyboard focus,
book/reference/style filters, empty/reset states, artwork notes, reduced motion
and shared playback, seeking, navigation, volume, failure/retry and filtering
during playback. Counts come from actual song references, not requests.
Commit source inputs and builders, not ignored `dist/` output.

At mobile widths up to 600px, the catalog uses two equal tile columns, including
320px portrait. Titles wrap within each tile and Play keeps its 44px touch target.
Wider layouts retain the auto-fitting grid.

Build-time validation rejects malformed or duplicate IDs, unsafe URLs, invalid
references, ambiguous mappings and broken artwork provenance. The browser suite
uses local media fixtures; it does not prove live GCS availability.
For fresh-context real-media checks, run `FIRE_REAL_MEDIA=1 npm run test:fire`
(set the environment variable using your shell's syntax). This exercises the
first mouse, keyboard and touch gesture without browser muting or autoplay
overrides, and verifies advancing media time, switching, ordered ended
advancement and shuffled navigation. Set `FIRE_PUBLIC_BASE=https://main-branch.com`
as well to verify the published page instead of the local build.

## Direct playback and hosting

The [migration plan](../plans/word-made-fire-direct-player.md) records cutover,
rollback and rights boundaries. Public MP3s live in project `stoked-516418`,
bucket `stoked-516418-word-made-fire-media`, Standard storage in `us-east1`.
Paths are `songs/UUID/audio.mp3`; title changes never change identity or paths.
The unchanged `playback.json` preserves the original export links, titles,
hashes, byte counts, generations, durations and original verification receipts.
`delivery.json` separately records enriched delivery hashes/bytes/generations,
embedded tags, preserved audio/artwork proofs and fresh public verification.
These are reviewed snapshots, not runtime remote dependencies.

### Download metadata

On 2026-12-02 all 14 public MP3 delivery copies received actual embedded ID3v2.4
Title values matching their current exact-UUID catalog/Suno titles, with Artist,
Album and Album Artist set to **Word Made Fire**. Album Artist is written as both
`TPE2` and `TXXX:ALBUMARTIST` for music-library compatibility. HTML labels and
HTTP custom metadata are not substitutes for these embedded tags.

Mutagen 1.47.0 serialized only changed frames; nonconflicting frame bytes,
including lyrics and source identity, and every byte after ID3v2 were preserved.
The 12 already approved embedded covers were retained. Only the obsolete cross
covers in Take Up Your Cross and Tomorrow's Wonders were replaced, using the
exact approved local JPEG bytes described above. No artwork was regenerated,
no audio was transcoded and no original Suno source/export was modified.
The original exports total 48,276,643 bytes; tagged delivery copies total
48,601,989 bytes. Increased sizes are tags/artwork, not changed audio.

An independent non-author review pinned the candidate manifest before the
existing publisher uploaded. Publication used fresh per-object and manifest
generation/metageneration preconditions. The public manifest generation
`1796221732812054` has SHA-256
`60d65c43680b93e9488acfa6a2d9436ef181580fcdf85af19c551bce70fdf7c9`.
Fresh downloads of all 14 delivery objects were independently hash-checked,
read by the Windows media property handler and compared with unchanged native
and browser durations. First/midpoint byte ranges returned exact 206 bytes;
real public audio decoded, sought to midpoint and advanced during playback.
Muted automated playback does not claim an acoustic listening review.

The shared player and Open MP3 use the same stable `songs/UUID/audio.mp3` base
path plus `?v=<full delivery SHA-256>`, avoiding hour-cached original URLs.
Open MP3 remains normal navigation, without a new forced-download behavior.
Keep the original-export receipt immutable: future changes need a separately
reviewed delivery receipt and actual publication before website references
change. Builds verify its source-receipt hash and do not fetch remote manifests.
Do not rerun the initial migration's original-byte scripts or create-only
manifest upload over this delivery.

For rollback, the retained publisher restores exact retained original bytes
only against the actual replacement object generations, then restores the
before-manifest against its actual replacement generation. Stop on concurrent
drift; never overwrite blindly. Coordinate a normal reviewed website-reference
rollback if already deployed. Keep original/candidate bytes and both sets of
receipts distinct; repository rollback alone does not roll back GCS.

One page-global audio element uses `preload="none"` without autoplay.
On fresh initialization with no selection, the controller selects a random playable
catalog song once, populating the dock's normal artwork and details while paused.
Global Play starts that preselected song directly within the first user gesture.
Initialization preserves an established selection and queue; rendering, filtering,
resizing and route updates do not rerandomize it or enable Shuffle.
Card Play selects and starts that song in a persistent dock;
the active card and dock share play/pause state. Selecting another song replaces
the same element's source, never adding another player. Closing liner notes,
scrolling and filtering (including hiding the current song) leave playback alone.
Play All starts the full library in catalog order. Shuffle starts a Fisher-Yates
queue containing every song once, with no repeats before the queue ends.
Previous/next and ended advancement follow the active queue and stop at its
boundaries, regardless of filters. Selecting a different card restores catalog
order starting at that song; toggling the current card preserves the queue.
The dock shows the current queue position/total beside the title, with ordered
or shuffled mode included in its accessible label. Both library actions and card
selection call `play()` synchronously within the initiating gesture; playing
state is confirmed by actual playback, not merely a pending play request.
The dock shows artwork, title, passage reference, seek/elapsed/duration and
volume/mute controls (subject to browser/device volume support). Its measured
height reserves page space, including after responsive layout changes.
On desktop and mobile, the volume icon opens a slider and mute control on
click/tap, and the adjacent overflow icon opens the original Open MP3 and
Listen on Suno links without changing their destinations or navigation behavior.
Both disclosures support keyboard activation, Escape with focus return, outside
dismissal and normal Tab navigation; only one stays open. Controls retain
44-pixel touch targets and visible keyboard focus. Playing/Paused announcements
remain available to screen readers without redundant visible text. Loading,
errors and end-of-library feedback stay visible, with Retry on failure.
There is no persistent secondary metadata/link row or reserved space.
Activate the song title/chevron to collapse the dock to a thin bottom bar with
only the title, play/pause and playback progress; activate the title again to
restore all controls. Both modes keep the same audio, selection and queue,
including across viewport changes. The title remains a 44-pixel keyboard/touch
control, and the page's reserved bottom space follows the actual dock height.
Playback failures reopen the full controls so Retry and source links stay usable.
Resizing does not reset
the shared audio or queue, and decorative layers add no layout height.
At 360 pixels and below, the decorative cover thumbnail gives its space to
the title and passage instead of shrinking the controls or clipping the text.
Failures show an explicit status, Retry and MP3/Suno fallback links; these source
links are also available while playing. Song-title Suno links remain available
without JavaScript. Decorative motion does not claim playback state. Playback
does not persist across document navigation.

The dock's Emberline is decorative: a fine orange/gold upper edge with small
drifting points inside the bar, behind the existing controls. It retains the
selected original A's three fine, phase-offset strands and wave geometry;
20 CSS pixels of decorative headroom keep their crests and glow unclipped.
When checking its appearance, compare time-separated desktop/mobile views
during actual advancing playback: changing canvas pixels alone does not prove
the ribbon visibly undulates. Interior embers must remain unobscured.
It shares the site motion scheduler, runs at most 30 fps with at most 110 points and a
1920-by-512 backing canvas, and never analyzes audio. Only the shared audio's
`playing` event enables motion; pending play, pause, waiting, seeking, ended,
error and source changes stop it. Hidden documents freeze it, and reduced
motion (including preference changes) uses a static edge and glow instead.
Neither fallback nor decoration changes playback, queue state or controls.
Motion freeze checks first await dock/scene ResizeObserver delivery and the
same-clock canvas redraw. Visible loading feedback can resize the dock while
inactive; that geometry redraw is not animation. A focused native-frame
regression captures the old canvas before resize delivery and the resized
canvas at the identical clock, then checks exact clock and whole-pixel equality
over the settled inactive interval. Fire/core/motion CI limits remain 30/110/30
seconds.

Plain cross-origin HTML audio needs no JavaScript fetch, CORS change, proxy,
backend, Google login, API key or service-account credential. Do not expand
cloud permissions. Only public playback copies belong in this bucket; keep
private archives and masters separate and all audio outside Git. Paid billing
has a $10/month alert at 50%, 90% and 100%, not a spending cap.

The 2026-12-01 snapshot contains 14 real recordings, totaling 48,276,643 bytes.
Thirteen retain owner-request passage associations, not verified transcripts.
Take Up Your Cross has Matthew 16:24-26 explicitly identified in its public
Suno lyrics; its translation remains unverified. Its exact-song public page
identified the local source artwork and hip-hop / urban gospel / soul labels
on 2026-12-01. Existing cleared covers remain unchanged; this follows the same
owner-approved-cover provenance workflow, not a general artwork-license claim.
Exports/checksums do not establish music, artwork or Scripture-translation rights.
Check permissions separately before commercial publication.
