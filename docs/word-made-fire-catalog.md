# Word Made Fire catalog

## Source and coverage

The local snapshot is the public [Bible playlist by caltseng on Suno](https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706),
verified in a signed-out browser on 2026-11-28: 12 song links, titles and displayed
style labels. Each record's ID identifies its precise `/song/ID` source.
Style labels are copied from the playlist, not musical classifications inferred here.
No lyrics, audio files or account data are copied.

The owner's selected text treatment is Georgia italic, regular 400 weight, for
all three words in the subsite header, hero and footer branding. The existing
flame/sound-wave image is unchanged. The owner-provided Luke 24:32 tagline sits
beneath the hero name.

Only four titles explicitly identify a Bible reference: James One Twenty-Seven
(James 1:27), James One, Two Through Four (James 1:2-4), Jeremiah 29 (chapter only),
and Joshua Three, Five (Joshua 3:5). These are title-derived locators, not a claim
that lyrics were independently checked against an edition of Scripture.
The public inventory was refreshed in signed-out Microsoft Edge on 2026-11-28:
the same 12 IDs and titles remain present. The other eight records have unconfirmed references. Jeremiah's verses are
unconfirmed: searching Jeremiah 29 matches; Jeremiah 29:11 does not.
All 12 had style labels at verification; the editable model also supports unknown styles.
The snapshot is not exhaustive beyond that playlist/date and does not sync automatically.

## Owner edits

The 15 owner requests and shared production brief are retained in `data.cjs`,
separately from public songs. `requestSource` identifies the owner's brief relayed
on 2026-11-28; `requests` preserves passage, requested translation, musical
inspiration, descriptors and suggested title. No full Scripture/lyric text or
audio is included. The three Colossians requests remain distinct records:
1:15-20 NIV, 1:15-20 ESV and 1:15-18 NKJV. Suggested titles are not invented songs.
Only James 1:27, James 1:2-4 and Joshua 3:5 are mapped, via explicit public titles
and unique exact requested passages. `requestId` and `mappingEvidence` preserve
that evidence. A mapped NIV request does **not** establish a recording's edition.
The other 12 requests remain unmatched, including Jeremiah 29:7: a chapter title
is insufficient. Similar thematic titles alone are not mapping evidence.
Validation rejects ambiguous passage-only mappings (including Colossians variants).
New mappings need verified unique passage evidence; never assign a guessed ID.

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
The latest matched signed-out Edge comparison on 2026-11-28 returned media
error 4 and Suno's `/api/forbidden` media source for both the former 240px
iframe and compact 150px iframe; the direct embed also failed in that comparison.
Earlier direct-embed probes advanced past one second. Thus current iframe
play/pause-through-disclosure could not be confirmed against the live provider.
The opt-in live test reports that failure, not a fabricated pass; structural
iframe identity/control preservation and unavailable-provider fallback pass
locally. No provider denial, authentication or origin restriction was bypassed.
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
verified state connection exists. There are no animation/polling loops at idle
or in hidden tabs; reduced motion uses the same non-animated disclosure.

Each compact tile reveals a scrollable metadata reverse side on hover or keyboard
focus, with native Details/Enter/click/touch and Escape equivalents. Its source
link, player iframe and close/provider controls remain outside the reverse side.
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

`npm run build`, `npm run check` and `npm run test:features` cover source validation,
combined filters, reference ranges, unknown metadata, reset/empty state, safe URLs,
keyboard/mobile/home journeys, nested paths and no-JavaScript listening links.
For the real provider playback check, set `FIRE_LIVE_SUNO=1` before
`npm run test:features`. This opt-in check needs public network access; ordinary
CI does not depend on third-party availability. It records advancing playback
timestamps and a player screenshot under `.tmp/browser-check/`.
The browser checks measure idle card height (at most 230px in the tested layouts),
44px touch targets, stable iframe identity, disclosure/reduced-motion behavior,
safe fallback/error copy and resistance to unverified playback messages. Live
mode checks real provider play/pause and advancing time while toggling details;
it does not turn privileged test inspection into a runtime API claim.
Matched measurements on the same 12-record set in Edge: idle cards are 204px
high versus a 244px baseline mean (256px at 320px width), a 17-20% reduction.
The 1440px layout fits four columns rather than three. Metadata disclosure does
not change those idle dimensions.
