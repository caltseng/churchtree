# Word Made Fire catalog

## Source and coverage

The local snapshot is the public [Bible playlist by caltseng on Suno](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706),
verified in a signed-out browser on 2026-11-28: 12 song links, titles and displayed
style labels. Each record's ID identifies its precise `/song/ID` source.
Style labels are copied from the playlist, not musical classifications inferred here.
No lyrics, audio files or account data are copied.

Only four titles explicitly identify a Bible reference: James One Twenty-Seven
(James 1:27), James One, Two Through Four (James 1:2-4), Jeremiah 29 (chapter only),
and Joshua Three, Five (Joshua 3:5). These are title-derived locators, not a claim
that lyrics were independently checked against an edition of Scripture.
The other eight records have unconfirmed references. Jeremiah's verses are
unconfirmed: searching Jeremiah 29 matches; Jeremiah 29:11 does not.
All 12 had style labels at verification; the editable model also supports unknown styles.
The snapshot is not exhaustive beyond that playlist/date and does not sync automatically.

## Owner edits

Edit `word-made-fire/data.cjs`, then rebuild. Add a record with its actual Suno UUID,
verified title, `references`, `styles` and `embed`.
Use `references: []` and `styles: []` for unconfirmed fields. Never fill gaps with guesses.
Each reference has `book` (full name), `chapter` (positive integer), `start` and
`end` (inclusive positive verse numbers). For a chapter-only reference set both
`start` and `end` to `null`. Multiple references and styles are supported.
Keep verification provenance in the input comments and these notes when correcting
metadata; update `verifiedOn` after checking the public source.

Use `embed: 'suno'` for the optional hosted player, or `embed: null` for links only.
The builder derives listening/embedding URLs from the validated UUID; do not
paste HTML, scripts, iframe code or arbitrary URLs into the input.
Build-time validation rejects malformed IDs, source URLs, references and duplicate IDs.
New styles automatically appear in the select. No integration or scheduler is needed.
Full book names work; the current aliases are Jas/Jas./Jms/Jam, Jer and Josh.
Reference matching respects exact chapters and overlapping verse ranges.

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
Loading the iframe does not autoplay; playback
requires pressing Suno's play control. Unload player or filtering a playing card
out removes its iframe and stops playback.

The frame has only scripts, same-origin and popup sandbox permissions, with
`encrypted-media` delegated (not autoplay), no referrer, and a narrowly validated
`https://suno.com/embed/UUID` source. No global security headers are weakened.
Suno controls its player, availability and privacy; future browser/provider changes
can break playback. Every card retains a direct `/song/UUID` listening link and the
playlist link remains available. Set an affected song's `embed` to `null` rather
than replacing a failed embed with a fake player.

## Checks

`npm run build`, `npm run check` and `npm run test:features` cover source validation,
combined filters, reference ranges, unknown metadata, reset/empty state, safe URLs,
keyboard/mobile/home journeys, nested paths and no-JavaScript listening links.
For the real provider playback check, set `FIRE_LIVE_SUNO=1` before
`npm run test:features`. This opt-in check needs public network access; ordinary
CI does not depend on third-party availability. It records advancing playback
timestamps and a player screenshot under `.tmp/browser-check/`.
