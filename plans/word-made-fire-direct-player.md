# Word Made Fire: direct-player migration

Updated 2026-12-01. Supersedes provider-selection and export-pending advice.
Implementation in this change is not by itself a verified production cutover.

## Confirmed prerequisites

Public playback MP3s are already in Google Cloud Storage: project
`stoked-516418`, bucket `stoked-516418-word-made-fire-media`, Standard storage,
`us-east1`. All 14 current recordings were exported unchanged from the owner's
Suno account: 48,276,643 bytes. The
[public export inventory and receipts](https://storage.googleapis.com/stoked-516418-word-made-fire-media/manifest.json)
record anonymous checksum matches, `audio/mpeg`, byte-range 206 responses and
browser metadata, seeking and muted playback checks for all 14 files.
Paid billing is enabled with a $10/month alert at 50%, 90% and 100%;
alerts do not cap charges or stop downloads.

The full Suno UUID is the stable identity, not title or filename.
Audio paths are `songs/UUID/audio.mp3`. Object custom metadata records source URL,
Suno ID and SHA-256. The reviewed local snapshot in
`word-made-fire/playback.json` remains the immutable original-export receipt:
original/current titles, associated Scripture, source/storage URLs, original
sizes/durations/generations and historical evidence. The 2026-12-02 tagged
delivery is separately recorded in `word-made-fire/delivery.json`; the public
manifest now distinguishes `sourceExport` from actual delivery bytes.

The delivery corrects embedded Title/Artist/Album/Album Artist for all 14 songs
without changing any post-ID3 audio bytes or durations. Only the two obsolete
embedded cross covers were replaced with exact already approved JPEGs.
See [download metadata and rollback](../docs/word-made-fire-catalog.md#download-metadata)
for published generation/hash evidence, independent readers and the
generation-fenced publisher handoff. Website playback and Open MP3 append the
full delivery SHA-256 as `?v=` while preserving UUID base paths. Original-byte
assertions above describe the immutable exports, not enriched delivery files.

| Original title | Current title | Associated Scripture |
| --- | --- | --- |
| James One Twenty-Seven | Pure & Faultless | James 1:27 |
| James One, Two Through Four | Nothing Lacking | James 1:2-4 |
| Jeremiah 29 | Seek the Peace | Jeremiah 29:7 |
| Joshua Three, Five | Tomorrow's Wonders | Joshua 3:5 |

Take Up Your Cross (`f65f0acc-6ee1-4070-b582-b0b10f24f531`) is the
additional real recording. Its public Suno lyrics explicitly identify
Matthew 16:24-26; translation remains unverified. No tracks are invented for
unmatched requests from the original production brief.

## Repository implementation

1. Retain `word-made-fire/data.cjs` as the editorial catalog. Validate all 14
   snapshot UUIDs, titles, references and source/storage mappings at build time;
   preserve existing request mappings and translation caveats.
2. Replace Suno iframes with native HTML audio in the existing card layout.
   Open only on request, use `preload="none"` and no autoplay, retain Suno
   title/source links and explicit MP3/Suno failure fallbacks. Closing,
   filtering out or opening another song stops and unloads the prior player.
3. Keep cleared artwork local. The additional recording's exact public source
   JPEG, retrieval time and hash follow the existing provenance/derivative
   workflow. Source availability is not proof of general licensing.
4. No backend, remote-manifest runtime fetch, authentication, credentials,
   proxy, infrastructure deployment or CORS change is needed for plain audio.
   Keep audio/private masters and backups outside Git and private materials
   outside the public bucket.

## Acceptance and delivery

Run the existing build/check/fire suites. Cover duplicate/missing IDs, exact
title/reference and direct URL mappings, media errors/fallback navigation,
no eager downloads/autoplay, keyboard playback/pause, seeking, one active player
and close/filter/supersede cleanup. Inspect generated HTML for no Suno iframe
dependency and exercise built desktop/mobile layouts. Local fixtures prove
behavior, not live service availability; separately check actual MP3 playback.

Deliver one ready PR to `main` through Churchtree CI/protections and Phalanx
`checked_in`. Current writer charter revision
`d1ab55f013cbea973a3e6aef68bcb777ac9eadf20e3bca489280635972221eb0`
requires independent non-author approval of the exact final head before merge.
Preserve the review receipt outside tracked source. Record merge, Pages
deployment and live-site verification separately; a merged PR is not proof of
deployed cutover.

## Rollback and continuing boundaries

If direct playback regresses, restore the prior embed builder/controller/template
while retaining the UUID inventory, updated titles, uploaded audio, local export
snapshot and receipts. Historical per-song `embed` metadata remains available
for this rollback; it does not control direct playback. Re-run checks and deliver
the rollback through the normal PR process; do not delete uploaded media.

Successful export does not establish music, artwork or Scripture-translation
licensing. Existing passage associations remain owner-request evidence, not
verified recording transcripts. Preserve those distinctions in editorial data
and listening notes. Earlier research remains historical: Phalanx report item
`9e0cf2f9ed22485f97a34ef11b1bfcce`, revision
`57b55cfe9d4727d4a85ed5c2000496bcd01687ccef27030c776814fe52f51392`.
This migration authorizes no new paid infrastructure or application backends.
