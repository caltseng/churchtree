---
name: word-made-fire-playlist-refresh
description: Sync the Word Made Fire catalog with the authoritative Suno Bible playlist, adding new recordings (owner MP3 exports, tagged GCS delivery copies, original artwork, pinned provenance) and removing songs no longer on the playlist. Use when asked to sync, update or refresh Word Made Fire from the Suno playlist.
---

# Word Made Fire playlist refresh

Use when the [Suno Bible playlist](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706)
and the site differ. This captures the workflows that delivered PR #152
(2026-12-04: additions only) and the 2026-12-05 sync (additions and a removal).
Read [the catalog guide](../../../docs/word-made-fire-catalog.md) and `AGENTS.md`
first; they remain authoritative. To write new songs, use the
[word-made-fire](../word-made-fire/SKILL.md) skill instead.

Also use this skill when the owner says "update everything", "sync with Suno",
or "update with the playlist". Reuse this workflow, not another refresh skill.
The [tracking matrix](../../../docs/word-made-fire-tracking.md) records each
UUID across Suno, website song/audio, website video/poster, and Instagram.
This is a manual request, not permission to create a recurring schedule.

**New-recording default:** each newly discovered distinct UUID needs both its
song and a finished **30-second music-and-animated-lyric preview on the website**.
Prioritize fitting realistic scenic footage; if no good scenic fit is available,
use real filmed fire with varied scenic settings and framing across recordings.
Never reuse source footage across recordings; crops, trims, speeds and grades
do not make a new source. Read the
[standing production workflow](../../../docs/word-made-fire-video-production.md#new-playlist-recordings-standing-default)
before starting. This is a manual refresh workflow, not scheduled or automatic
discovery, and does not authorize future Instagram posts.

The playlist is authoritative: the site shows exactly its UUIDs. Never re-export,
re-tag or re-upload existing songs, edit the pinned
`source-export-20261201.receipt`, or change or delete existing GCS objects;
`manifest.json` is the only object rewritten (appending additions, dropping
removals).

## Prerequisites

Confirm each before starting; locate existing installs rather than assuming PATH.

- **Owner Suno sign-in.** Suno's CDN audio is not publicly downloadable, so the
  owner's signed-in **Download → MP3** is the only valid source. Each export
  uses one of the owner's plan downloads.
- **Google Cloud SDK** already authenticated by the owner with object write on
  bucket `stoked-516418-word-made-fire-media` (project `stoked-516418`). It may
  not be on PATH; find the existing install and check `gcloud auth list`. Never
  create credentials, service accounts or IAM changes, and never print tokens.
- **Python 3 with Mutagen 1.47.0** (upstream commit `e38a475`), the version that
  produced every published delivery copy. The Cloud SDK's bundled Python works
  when no system Python exists. Do not add Python dependencies to the repo.
- **Microsoft Edge** for browser MP3 playback checks; Playwright's bundled
  Chromium lacks MP3 support and hangs.
- The repository's provisioned Node checks environment (`npm run ci`). A stale
  environment is a blocker for whoever provisions it; do not install packages
  to work around it.

Keep exports, candidates, receipts and scripts in a scratch folder outside the
repository. Only public playback copies belong in the bucket.

## 1. Compare playlist and catalog

1. List the playlist. The public endpoint
   `https://studio-api.prod.suno.com/api/playlist/<playlist-id>/?page=N` returns
   `num_total_results` and `playlist_clips[].clip` (`id`, `title`,
   `created_at`, `metadata.tags`, `image_large_url`). Read pages until the count
   is reached; cross-check the signed-out playlist page if the API changes.
2. Compare UUIDs, not titles, with `songs` in `app/word-made-fire/data.cjs`.
   - New UUID: candidate addition. A replacement UUID is a new entry, not a rename.
   - Catalog UUID missing from the playlist: **remove it** (owner decision,
     2026-12-05; this reverses the earlier keep-absences rule). See
     [Removals](#removals). Only remove after reading every page to the reported
     total; a failed or partial listing is not evidence of absence.
   - Same title or passage under two UUIDs: report it; do not merge or drop either.
   - Report added UUIDs, removed UUIDs and the unchanged count in the PR.
3. For each new UUID, read the signed-out `https://suno.com/song/<uuid>` page.
   Take styles from public `display_tags` or playlist labels, and the reference
   only from lyrics that explicitly name it. Translation stays unverified.
   Unknown values remain empty arrays.
4. Update `app/word-made-fire/tracking.json` with the complete playlist snapshot:
   check time, total, unique UUIDs, and each captured page's count and SHA-256.
   Preserve raw captures outside Git. Keep every previously tracked UUID;
   never remove historical rows. New recordings stay `blocked` with concrete
   dependencies until their reviewed song and finished preview can activate.
   Partial progress must not be reported as a completed synchronization.

## 2. Artwork

Download `https://cdn2.suno.ai/image_large_<uuid>.jpeg` to
`static/assets/word-made-fire/<uuid>.jpeg` and record its URL and SHA-256 in the
entry's `artwork`. Run `node app/word-made-fire/prepare-images.cjs`; commit the new
`.webp` files and `optimized/manifest.json` with the originals. Existing outputs
must stay byte-identical. The MP3's embedded cover normally differs from the
site JPEG; preserve it.
Preparation accepts `PLAYWRIGHT_CHANNEL=msedge` for an existing Edge install.
Browser/encoder changes can regenerate different bytes for unchanged inputs;
retain those inputs' verified existing derivatives and manifest entries while
adding only new covers. Do not commit unrelated logo/background/cover churn
or overwrite another session's edits during reconciliation.

## 3. Owner export

Check the owner's existing normal browser profile through ordinary UI before
asking them to export manually. A signed-out isolated browser canvas does not
mean their normal Edge profile is signed out. The existing owner profile
resolved the 2026-12-14 refresh without a new login: the exact song page exposed
**Edit song details** and **More options → Download → MP3 → Unlock & Download**.
Never read cookies, tokens, private authentication stores or hidden APIs.

Verify the intended format and enabled action before downloading. Suno's format
buttons toggle, and the previous MP3 selection persists across songs: blindly
clicking MP3 again can deselect it and disable **Unlock & Download**. Invoke the
download once, then reconcile the actual completed Downloads file before any
retry. Keep Suno's default filename `<Title>.mp3` and preserve the original.

Only if normal owner UI access remains unavailable, ask the owner (a Needs-you
question under Phalanx) for the export or a signed-in browser. The in-app browser
cannot hand off Windows Hello passkeys; offer **Try another way** (phone prompt
or password) or a normal-browser download. Do other work while waiting.

## 4. Prepare tagged delivery copies

Copy each export unchanged to `originals/<uuid>.mp3`, then build
`candidates/<uuid>.mp3` by rewriting only the ID3v2.4 tag (no ID3v1):

- Replace `TIT2` (catalog title) and `TPE1`, `TALB`, `TPE2` with
  `Word Made Fire`; add `TXXX:ALBUMARTIST` = `Word Made Fire`.
- Keep every other raw frame byte-for-byte, including `APIC` and lyrics, and
  append 4096 bytes of padding.
- Require: bytes after the ID3 tag identical; duration, sample rate and
  channels unchanged; exactly one unchanged `APIC`; no pre-existing
  `TXXX:ALBUMARTIST`. Never transcode or overwrite a local file.

First prove the method: re-tag an already-published original and require the
result to equal its published delivery bytes exactly (it did for #152).

Write `candidate-manifest.json` with each song's UUID, title, reference,
expected duration, object name `songs/<uuid>/audio.mp3`, original and delivery
SHA-256/bytes, tags, audio payload hash and artwork hashes. Then obtain an
**independent non-author read-only review** of the originals, candidates and
publish code that approves that exact manifest SHA-256, before any upload.

## 5. Publish to GCS with generation fences

Use an access token from `gcloud auth print-access-token` with the Cloud Storage
JSON API. Append every effect to a durable local event log and receipt before
continuing.

1. Require the expected bucket project, and that `manifest.json` generation and
   SHA-256 match `delivery.json` `publishedManifest`.
2. For each song, upload the original export with `ifGenerationMatch=0`, then
   replace it with the tagged copy fenced by `ifGenerationMatch` and
   `ifMetagenerationMatch` of that exact original. Set `contentType audio/mpeg`,
   `cacheControl public,max-age=3600`, `contentDisposition inline` and metadata
   `suno-id`, `suno-url`, `sha256`. An unexpected existing object means stop and
   reconcile, never overwrite.
3. Append the new entries to the downloaded manifest and drop removed UUIDs'
   entries (never edit other existing ones), then upload it fenced on its prior
   generation and metageneration. Keep each dropped entry in the local receipt.
4. Anonymously verify each public URL (`?v=<delivery sha256>` for audio): exact
   bytes and `x-goog-generation`, plus `206` ranges with exact `Content-Range`
   at byte 0 and the midpoint. Read tags back with a native reader (Windows
   property handler), and in Edge seek to the midpoint and confirm muted
   playback advances. Muted checks are not listening.

Retain the exact originals, candidates, before-manifest and receipts for rollback.

## 6. Repository changes

- `app/word-made-fire/data.cjs`: append each song (UUID, title, references, styles,
  `embed: 'suno'`, `mappingEvidence` naming source and date, `artwork`) and
  update the header comment's inventory and dates.
- `app/word-made-fire/playback.json`: append original-export records (UUID,
  `originalTitle`, bytes, sha256, audio, original `storageGeneration`) plus a
  dated note. Keep `sourceReceipt` unchanged.
- `app/word-made-fire/delivery.json`: append each delivery record (`sourceExport`,
  `metadata`, `audio`, `artwork`, `verification`), add an `additions` entry
  (`revision`, `candidateManifestSha256`, `sunoIds`, `preparation`,
  `independentReview`) and update `publishedManifest` to the new generation,
  SHA-256, bytes and verification time.
- Replace hard-coded song counts in docs with count-free wording.
- For each new UUID, produce and review the finished 30-second preview under the
  [production guide](../../../docs/word-made-fire-video-production.md), preserving
  original-speed audio, verified lyrics/cues, exact source offset, numeric
  references, branding and source/license/hash provenance. Use unique footage,
  scenic-first with real-fire fallback; vary fire settings and wide, medium and
  close framing across recordings. Host immutable checksum-pinned MP4/poster
  pairs and add their reviewed `app/word-made-fire/videos.json` entries under the
  [video contract](../../../docs/word-made-fire-catalog.md#optional-videos).
  Preserve unrelated approved video entries and existing audio. An audio-only
  addition or draft video is incomplete; report input, rights, review or hosting
  blockers rather than activating placeholders.

### Removals

For each catalog UUID absent from the playlist:

- Delete its `songs` entry from `data.cjs` (keep its owner `requests`; fix any
  other entry's `mappingEvidence` that names it), its `playback.json` and
  `delivery.json` `songs` records, its `static/assets/word-made-fire/<uuid>.jpeg`,
  optimized `.webp` and `optimized/manifest.json` cover. Git history retains them.
- Add a `delivery.json` `removals` entry (`revision`, `sunoIds`, `reason`,
  `playlistCheckedAt`, `retainedObjects` with object name and generation).
- Drop it from the published `manifest.json` as in step 5.3. **Never delete
  its bucket objects**; list them in the PR for rollback. Rollback restores the
  removed records from Git and the before-manifest against the new generation.
- Its original export stays in the pinned receipt; the build guard only checks
  receipt entries that remain in `playback.json`.
- Remove its active `videos.json` entry too; retain its full immutable
  audio/video/poster URLs and audio generation in the tracking row's `retained`.
  Mark the row `retired`, retaining prior Reel identities and media digests.
  Never delete cloud media. **Keep matching Instagram Reels online as historical
  posts**, for this and future playlist removals (owner decision, 2026-12-14).
  Do not ask for social deletion each refresh. Hand off exact UUID/permalink
  mappings as retained history; preserve prior verified deletions as facts.
  In particular preserve the original space/victory Death Swallowed Up Reel
  unless the owner explicitly changes that protection.

### Cross-platform receipts and matrix

The Instagram operator may work separately. Do not race their browser or infer
publication from an MP4, a batch count, or a stale journal. Request their final
per-recording receipts. Distinguish website availability from social publication,
and keep all old/new Reel identities. A newer verified deletion receipt takes
precedence over an earlier "archive unavailable / original preserved" entry.

Record only public evidence in `tracking.json`: matching immutable video URL
and full SHA-256, optional poster SHA-256, exact permalink, verified status,
and source receipt SHA-256 plus entry/event locator. Never copy private journals,
local paths, lyrics, credentials or account session information into Git.
The operator can provide a public-only `{songId, reel}` receipt for:

```sh
node app/word-made-fire/tracking.cjs --import-instagram <public-receipt.json>
```

This only records evidence, never posts/deletes. It rejects protected deletions,
media reassignment and stale publication receipts over verified deletions.
For other changes edit the JSON, then regenerate the readable matrix:

```sh
node app/word-made-fire/tracking.cjs --write
node app/word-made-fire/tracking.cjs
```

The build checks consistency against the active catalog and complete playlist
snapshot; it does not fetch Suno or prove live deployment. Hand off new videos
with exact UUID, video/cover paths and SHA-256, excerpt offset, source/license
credit, restrained caption (never "30-second"), AI disclosure on and Facebook
off. Reconcile confirmed Instagram outcomes before claiming the entire
multi-platform request complete; report missing exports, preview review or
unverified publication as explicit blockers. Retained historical Reels are not
a retirement blocker.

`app/scripts/test-build-guards.cjs` rejects any playback song absent from the pinned
receipt unless `additions` lists it with a matching `sourceExport`.

## 7. Validate and deliver

Run `npm run ci` and `npm run test:fire-real-media` (live GCS playback). Confirm
`dist/word-made-fire/` shows every card with its `?v=<delivery sha256>` audio
URL and no card for a removed UUID. Then follow `AGENTS.md`: commit only source
inputs and open a PR to `main` listing added and removed UUIDs, the unchanged
count, retained bucket objects, new previews, media proof and checks. Complete
the production guide's encoded-media, listening, timing, phone-readability and
player checks for each new preview. Obtain any
required independent final-head approval and merge only with green CI. After
merge, confirm the deployed page lists exactly the playlist's songs and each
new UUID's Watch control plays its matching finished 30-second preview.

## Pitfalls

- Never copy lyrics, Scripture text, audio, credentials or account data into the
  repository, or record session-only paths as prerequisites.
- Exports and checksums do not establish music, artwork or translation rights.
- Titles can change; object paths and identity are keyed by UUID.
