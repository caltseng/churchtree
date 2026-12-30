# Word Made Fire catalog editing

Edit `app/word-made-fire/data.cjs`, not generated pages or bundles. For creating
lyrics and style prompts, use the [Word Made Fire skill](../.agents/skills/word-made-fire/SKILL.md).
To sync with the Suno Bible playlist (add new recordings, remove absent ones),
follow the [playlist refresh skill](../.agents/skills/word-made-fire-playlist-refresh/SKILL.md).
For music and lyric videos, follow the
[video production guide](word-made-fire-video-production.md), including the
[standing workflow for new recordings](word-made-fire-video-production.md#new-playlist-recordings-standing-default).
The [tracking matrix](word-made-fire-tracking.md) distinguishes playlist
membership, website availability, finished previews, verified Instagram
publication and retired history by recording UUID. It also names incomplete
dependencies; an available video is not proof of a published Reel.

## Add or correct a song

1. Check the actual public recording and the approved
   [Bible playlist](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706).
   Record the exact Suno UUID, title and public style labels. A replacement UUID
   is a different entry, not a rename. The playlist is authoritative: a catalog
   UUID absent from a complete playlist listing is removed, with its bucket
   objects retained for rollback. Syncs are run manually, not automatically.
2. Set `references` and `styles` only from confirmed evidence; use empty arrays
   for unknown values. A reference has the full canonical `book` name, a positive
   `chapter` and inclusive positive verse `start`/`end` (both `null` for a whole
   chapter). Book names, abbreviations and search aliases live in
   `app/word-made-fire/books.js`. The Style filter groups labels that differ only
   in capitalization or surrounding whitespace, using the first provider label
   for the choice. Each recording still displays its original labels and title.
3. Keep `requests` separate from public `songs`. Preserve `requestId` and
   `mappingEvidence` for a supported association. A request's translation or
   inspiration does not verify the recording's wording or genre; do not invent
   tracks for unmatched requests. Liner notes label this field as requested
   inspiration, separate from the recording's metadata and credits.
4. Keep source links and correction evidence in the editorial input. Do not copy
   lyrics, Scripture text, audio or account data into the catalog.
5. Add the reviewed export entry (UUID, original title, bytes, SHA-256, storage
   generation and audio properties) to `app/word-made-fire/playback.json`, keeping
   its UUIDs in exact one-to-one correspondence with the editorial songs.
   Current titles and references belong only in `app/word-made-fire/data.cjs`. The builder derives Suno source and
   playback URLs from each UUID; do not add audio bytes, credentials, iframe
   markup or arbitrary playback URLs.

## Artwork

Use the recording's actual public metadata, not a nearby playlist row. Save the
original source JPEG at `static/assets/word-made-fire/UUID.jpeg` and set `artwork` to
the exact source URL, source notes and SHA-256; update file and digest together.
Do not generate, recompress or substitute artwork, or infer a general Suno
artwork license. For asset-ID (`image_large_ast_...`) URLs, also set
`sourceSongUrl` to the song page whose metadata identifies that image.

If artwork is genuinely unavailable, use `artwork: null` with explicit
`artworkGap` evidence; only that permits the branded fallback. Missing files and
digest mismatches fail the build.

After changing originals, run `node app/word-made-fire/prepare-images.cjs` and commit
the optimized covers and `optimized/manifest.json` with the originals.
Like the browser checks, preparation accepts `PLAYWRIGHT_CHANNEL=msedge` to use
an existing Edge installation; otherwise it uses provisioned Chromium. Verify
that retained derivatives remain byte-identical when adding artwork.

## Hosting

Public MP3s live in Google Cloud project `stoked-516418`, bucket
`stoked-516418-word-made-fire-media`, at `songs/UUID/audio.mp3`. Title changes
never change identity or paths. The page plays them through one shared HTML audio
element; it needs no CORS change, proxy, backend or credentials. Only public
playback copies belong in the bucket; keep masters and all audio outside Git.
Do not expand cloud permissions.

Each recording's Share control uses the canonical `/word-made-fire/?song=UUID`
URL, so links survive title changes and catalog reordering. Linked songs try to
play on arrival; if autoplay is blocked, the player keeps the song selected for
one-tap playback. Removed UUIDs open the usual paused landing view.

The `playback.json` `sourceReceipt` pins the byte-exact original export receipt in
`app/word-made-fire/source-export-20261201.receipt`, which the builder verifies
offline. The build never fetches remote manifests or live Suno images.

## Build and validate

Run `npm run build`, `npm run check` and `npm run test:fire` (or the full
`npm test`). Validation rejects malformed or duplicate IDs, unsafe URLs, invalid
references, ambiguous mappings, inventory mismatches and broken artwork
provenance. The browser suite uses local media fixtures;
`npm run test:fire-real-media` checks live playback.

Inspect `dist/word-made-fire/` at desktop and mobile sizes, including filters,
keyboard focus and playback. Commit source inputs and builders, not `dist/`.

## Optional videos

Audio remains the default. `app/word-made-fire/videos.json` is a separate
editorial list: do not add rough studies, placeholder cloud URLs or
unapproved media. Each entry adds one secondary Watch control to its song.
Songs without an entry keep their existing audio-only controls.
Adding a video does not change existing audio-first playback or unrelated entries.

The Ember Room video dialog browses available videos in catalog order, wrapping
at either end. Smaller Previous/Next poster cards flank the centered current
video on desktop and phones, with arrow icons, titles and style labels distinguishing
recordings. Only the current video is loaded; neighbors use posters, never
additional players. Navigation preserves paused/playing intent for previews;
full videos still wait for Play. Left/Right navigate from the close and neighbor
buttons, leaving seek-slider and native fullscreen keyboard controls unchanged.
The viewer includes labeled play/pause, seek, mute and fullscreen controls.
Browsing replaces and unloads the prior video without changing the audio queue.
Closing returns focus to the original Watch control and never resumes audio.

The viewer reserves text rows in CSS without measuring catalog copy or handling
resize in JavaScript. Poster frames have their own
geometry before images load. Keep navigation, loading/status messages and
short-viewport scrolling from resizing or recentering the stage and controls.
`npm run test:fire-layout` measures rendered frames through delayed poster/media loads,
catalog navigation and wraparound, including browsing after dialog scrolling. It
also checks that dialog copy is at least 11 pixels on mobile portrait and landscape.
Scrolling itself does not change the selected recording.
Set `CHURCHTREE_TEST_CPU_THROTTLING_RATE=4` before running the layout test
to exercise it with Chromium CPU throttling.
Video info stays open while browsing, with reserved description space, so
selection does not collapse the disclosure or move the stage. Reopening Watch
starts with Video info closed.

Each video has a concise public `description` of its song/passage or
illustrative scenery. Video info shows
this listener-facing text, the AI-music disclosure, and footage source/license
links; creator credit remains visible. Keep caption-timing and scene-context
notes that help viewers interpret the video. Keep translation verification
status, alignment, model comparisons, encoding, audio offsets and review
caveats in the UUID-keyed `video-production-notes.json` and production evidence
records, not in generated public data attributes or listener copy. Those
internal notes are not listening or timing approval and must not be used as
fallback public descriptions.

The previously published recordings have 30-second passage/chorus previews with lyric
captions, original-speed audio and digest-pinned public MP4s and posters.
The 2026-12-13 revision changed nine previews to distinct owner-selected filmed
fire settings with wide, medium and close framing; the other entries were
unchanged. No source footage was shared across that revision's recordings. See the
[replacement decision and footage provenance](word-made-fire-video-production.md#websitelocal-fire-replacement-decision-2026-12-13).
The retired cinematic Worthy Is The Lamb
(UUID ending `6746918205e1`) is distinct from the theatrical recording
(`00b1ab22ca14`); their independent preview assets remain retained. Cinematic
left the complete Suno playlist on 2026-12-14 and is no longer active on the
website; theatrical remains active. The two 2026-12-14 additions use distinct
[forest sunlight and mountain-walk footage](word-made-fire-video-production.md#new-playlist-scenic-previews-2026-12-14).
The 2026-12-23 additions use distinct
[church, campfire-gathering, coastal-walk and waterfall footage](word-made-fire-video-production.md#new-playlist-scenic-previews-2026-12-23).
Withstand Him completes that playlist batch with an owner-approved
AI-generated image-layer animation, visibly credited as `AI-generated imagery.`
It reuses the already reviewed full-song audio delivery without rewriting
audio or the cloud manifest. Its rejected comparisons and unselected procedural
studies remain inactive; Instagram requires a separate publication receipt.
See the matrix for current availability and social history. Death Swallowed Up now uses fire in
snow, explicitly replacing its website space-flight preview while retaining
the exact 30-second audio excerpt starting at 23.8 seconds and its authored
caption cues. Its full-song production is unchanged.
The earlier 15-second studies remain inactive; their retained media objects are
not production availability. Their local review demo is not the production
catalog.

The current revision groups each title and numeric Scripture reference into one
two-line header with matching typography. Phrase-level captions were rechecked
with local speech-model evidence; sustained-note boundaries remain approximate.
This is not a claim of human listening review or exact karaoke synchronization.
Each entry preserves its recording-relative source offset and public imagery
provenance. Fire previews credit their current footage creator with a source
and license link in Video info; superseded footage credits remain with their
historical production artifacts. Older media objects remain preserved but inactive.
Website video availability does not establish Instagram publication; verified
social outcomes and historical posts are tracked separately in the matrix.

An entry has these fields:

| Field | Required value |
| --- | --- |
| `songId` | Existing recording UUID; at most one video per song |
| `kind` | `preview` for an excerpt; `full` only for the entire recording |
| `src` | Actual public HTTPS MP4 URL under this song's existing bucket directory |
| `poster` | Actual public HTTPS JPEG or WebP URL under the same directory |
| `durationSeconds` | Measured positive duration, including fractional seconds |
| `width`, `height` | Actual encoded pixel dimensions (positive integers) |
| `description` | Short audience-facing description of the excerpt and imagery, with any meaningful lyric-sync or interpretation caveat |
| `credit` | Visible creator/publisher credit and any caveat needed to interpret the imagery |
| `sourceAudioStartSeconds` | Internal nonnegative recording-relative excerpt offset; `0` for a full video |
| `sourceUrl`, `licenseUrl` | Optional direct HTTPS footage source and reuse-terms links |

`description` appears behind **Video info**, alongside the source and license
links. Creator credit stays visible next to the video. Preserve meaningful
qualifications, including symbolic imagery and upscaled source resolution.
Keep source offsets in the catalog, not in the generated page. Keep model
comparisons, alignment review, edit settings and other production evidence in
the [production notes](../app/word-made-fire/video-production-notes.json) or
the appropriate production receipt, keyed by recording UUID.

Both URLs must use
`https://storage.googleapis.com/stoked-516418-word-made-fire-media/songs/UUID/`,
a lowercase alphanumeric/hyphen filename, and `?v=SHA256` containing the
respective file's full lowercase SHA-256. Pin the actual delivered bytes, not a
local master. Filenames may differ from the audio filename. The build validates
metadata offline; it does not fetch files or establish publication approval.

Supply **H.264/yuv420p + AAC MP4, fast-start**, and a separately exported poster
with the same composition/aspect ratio. Portrait 1080x1920 (9:16) is the existing
production default, not a player restriction: landscape also fits without
cropping. A roughly 540x960 poster is sufficient for a portrait dialog; prefer
a small delivery file. No video, audio or poster bytes belong in Git.
The [production guide](word-made-fire-video-production.md) still governs creative,
lyric/readability, watermark, timing and rights review. Burning in lyrics does
not verify the transcript or translation.

Before adding an entry, verify the hosted MP4/poster bytes and hashes, MP4
Content-Type and byte-range seeking, poster readability, and actual playback.
Use the existing public-media hosting approach; do not broaden permissions.
There is no new backend, cloud provisioning or CORS requirement for this native
video player. If the object is not publicly playable under the existing policy,
leave the entry out and report the hosting blocker.

Watch opens a native modal dialog with a labeled preview/full-video distinction.
Opening pauses audio without changing its position, selection or queue. Video
and poster resources are not attached until Watch; video uses `preload="none"`.
Watch starts a preview after that intentional click; full videos wait for their
native Play control. Closing (including Escape) releases
the video, returns focus to Watch and leaves audio paused for intentional resume.
Starting either medium pauses the other. Errors are visible; close/reopen retries.

Run `npm run build`, `npm run check` and `npm run test:fire`. The browser suite
includes a silent synthetic portrait clip, desktop, narrow portrait and short
landscape checks, keyboard focus/Escape, deferred requests, playback coordination
and recovery. It does not publish or evaluate production creative assets.
For local review after building, run:

```sh
node app/word-made-fire/test-videos.cjs --preview
```

Open the printed loopback URL. Only the first two songs get fixture controls
(one preview, one full-video label); the visible demo banner and synthetic frames
identify them as test media. The fixture exists only in memory on this local
server, not in `dist/`, the production catalog, cloud storage or Git. Audio still
uses the unchanged existing delivery URLs. Stop this server after review.

## Download metadata

`app/word-made-fire/delivery.json` separately pins every published tagged copy and original
hashes/bytes/generations. Embedded Title matches the current UUID's catalog/Suno
title; Artist, Album and Album Artist are **Word Made Fire** (`TPE2` and
`TXXX:ALBUMARTIST`). Post-ID3 audio bytes, durations, lyrics and embedded
covers are unchanged; only the two obsolete cross covers use exact approved
replacement JPEGs. Source exports and their historical receipt remain immutable;
later owner exports are appended to `playback.json` and listed under
`app/word-made-fire/delivery.json` `additions`. Removed songs leave `songs` in
`app/word-made-fire/data.cjs`, `playback.json` and `delivery.json` and the
published manifest, and are listed under `delivery.json` `removals` with their
retained object generations.

Player and Open MP3 URLs append `?v=<full delivery SHA-256>` to stable UUID paths
to bypass cached originals. Publish reviewed bytes with fresh object/manifest
generation fences and verify actual downloads before changing these references.
Windows native tag reads, hashes, exact 206 ranges and muted browser seek/play
evidence are recorded per UUID; muted checks are not acoustic listening.
Rollback restores retained exact originals and before-manifest only against
actual replacement generations, then coordinates reviewed website references.

## Rights

Exports and checksums do not establish music, artwork or Scripture-translation
rights. Passage associations from owner requests are not verified transcripts.
Check permissions separately before commercial publication.
