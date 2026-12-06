# Word Made Fire catalog editing

Edit `word-made-fire/data.cjs`, not generated pages or bundles. For creating
lyrics and style prompts, use the [Word Made Fire skill](../.agents/skills/word-made-fire/SKILL.md).
To sync with the Suno Bible playlist (add new recordings, remove absent ones),
follow the [playlist refresh skill](../.agents/skills/word-made-fire-playlist-refresh/SKILL.md).
For music and lyric videos, follow the
[video production guide](word-made-fire-video-production.md).

## Add or correct a song

1. Check the actual public recording and the approved
   [Bible playlist](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706).
   Record the exact Suno UUID, title and public style labels. A replacement UUID
   is a different entry, not a rename. The playlist is authoritative: a catalog
   UUID absent from a complete playlist listing is removed (owner decision,
   2026-12-05), with its bucket objects retained for rollback. Syncs are run
   manually, not automatically.
2. Set `references` and `styles` only from confirmed evidence; use empty arrays
   for unknown values. A reference has the full canonical `book` name, a positive
   `chapter` and inclusive positive verse `start`/`end` (both `null` for a whole
   chapter). Book names, abbreviations and search aliases live in
   `word-made-fire/books.js`.
3. Keep `requests` separate from public `songs`. Preserve `requestId` and
   `mappingEvidence` for a supported association. A request's translation or
   inspiration does not verify the recording's wording or genre; do not invent
   tracks for unmatched requests.
4. Keep source links and correction evidence in the editorial input. Do not copy
   lyrics, Scripture text, audio or account data into the catalog.
5. Add the reviewed export entry (UUID, original title, bytes, SHA-256, storage
   generation and audio properties) to `word-made-fire/playback.json`, keeping
   its UUIDs in exact one-to-one correspondence with the editorial songs.
   Current titles and references belong only in `data.cjs`. The builder derives Suno source and
   playback URLs from each UUID; do not add audio bytes, credentials, iframe
   markup or arbitrary playback URLs.

## Artwork

Use the recording's actual public metadata, not a nearby playlist row. Save the
original source JPEG at `assets/word-made-fire/UUID.jpeg` and set `artwork` to
the exact source URL, source notes and SHA-256; update file and digest together.
Do not generate, recompress or substitute artwork, or infer a general Suno
artwork license. For asset-ID (`image_large_ast_...`) URLs, also set
`sourceSongUrl` to the song page whose metadata identifies that image.

If artwork is genuinely unavailable, use `artwork: null` with explicit
`artworkGap` evidence; only that permits the branded fallback. Missing files and
digest mismatches fail the build.

After changing originals, run `node word-made-fire/prepare-images.cjs` and commit
the optimized covers and `optimized/manifest.json` with the originals.

## Hosting

Public MP3s live in Google Cloud project `stoked-516418`, bucket
`stoked-516418-word-made-fire-media`, at `songs/UUID/audio.mp3`. Title changes
never change identity or paths. The page plays them through one shared HTML audio
element; it needs no CORS change, proxy, backend or credentials. Only public
playback copies belong in the bucket; keep masters and all audio outside Git.
Do not expand cloud permissions.

The `playback.json` `sourceReceipt` pins the byte-exact original export receipt in
`word-made-fire/source-export-20261201.receipt`, which the builder verifies
offline. The build never fetches remote manifests or live Suno images.

## Build and validate

Run `npm run build`, `npm run check` and `npm run test:fire` (or the full
`npm test`). Validation rejects malformed or duplicate IDs, unsafe URLs, invalid
references, ambiguous mappings, inventory mismatches and broken artwork
provenance. The browser suite uses local media fixtures;
`npm run test:fire-real-media` checks live playback.

Inspect `dist/word-made-fire/` at desktop and mobile sizes, including filters,
keyboard focus and playback. Commit source inputs and builders, not `dist/`.

## Download metadata

`delivery.json` separately pins every published tagged copy and original
hashes/bytes/generations. Embedded Title matches the current UUID's catalog/Suno
title; Artist, Album and Album Artist are **Word Made Fire** (`TPE2` and
`TXXX:ALBUMARTIST`). Post-ID3 audio bytes, durations, lyrics and embedded
covers are unchanged; only the two obsolete cross covers use exact approved
replacement JPEGs. Source exports and their historical receipt remain immutable;
later owner exports are appended to `playback.json` and listed under
`delivery.json` `additions`. Removed songs leave `songs` in `data.cjs`,
`playback.json` and `delivery.json` and the published manifest, and are listed
under `delivery.json` `removals` with their retained object generations.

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
