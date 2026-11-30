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
5. Use `embed: 'suno'` for the optional hosted player or `embed: null` for links
   only. The builder derives `/song/UUID` and `/embed/UUID` URLs from the validated
   ID. Do not paste iframe markup, scripts or arbitrary URLs.

## Source artwork

Check that recording's actual public metadata rather than guessing from a nearby
playlist row. For the owner's approved covers, save the original source JPEG
bytes at `assets/word-made-fire/UUID.jpeg`; set `artwork` to the exact source URL,
UTC retrieval time and SHA-256. Update the file and digest together. Do not
generate, recompress or substitute artwork, or infer a general Suno artwork license.
The source title link provides the recording's credit.

The builder checks UUID correspondence and local bytes before publishing
content-versioned image URLs. Builds use local originals, not live Suno requests.
If source artwork is genuinely unavailable, use `artwork: null` with explicit
`artworkGap` evidence. Only that documented gap permits the branded fallback and
visible "Suno artwork unavailable" label; missing files and digest mismatches fail.

## Rebuild and inspect

Run `npm run build`, `npm run check` and `npm run test:fire`. Inspect the generated
`dist/word-made-fire/` page at desktop and mobile sizes, including keyboard focus,
book/reference/style filters, empty/reset states, artwork notes, reduced motion
and player open/close. Counts come from actual song references, not requests.
Commit source inputs and builders, not ignored `dist/` output.

Build-time validation rejects malformed or duplicate IDs, unsafe URLs, invalid
references, ambiguous mappings and broken artwork provenance. The browser suite
uses local provider fixtures; it does not prove live playback.

## Playback limits

Keep the real restricted Suno iframe and direct song link. Opening a player
requires a separate gesture on Suno's own Play control. Iframe load is not proof
of playback, and the parent page cannot observe cross-origin media state or
forward a play gesture through a verified supported API. Do not invent a playing
state, bypass provider restrictions or connect decorative motion to guessed
playback. Closing a player or filtering its card out removes the iframe.

Live provider probes have returned HTTP 401 and media error 4 as well as successful
streaming, so browser CI makes no availability guarantee. Players show no status
messages or Retry control; the direct song-title link remains available. If an embed is unusable,
set `embed` to `null` and preserve the direct listening link rather than replacing
it with a fake player. Check translation permissions separately before commercial
publication; a requested translation is not a recording or licensing verification.
