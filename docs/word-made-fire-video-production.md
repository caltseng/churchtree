# Word Made Fire music and lyric videos

Reusable workflow, preserving creative decisions and production lessons.
This is a production guide, not a renderer or a publication-status record.
For recording identity, delivery and rights conventions, read the
[catalog guide](word-made-fire-catalog.md); for new songs, use the
[Word Made Fire skill](../.agents/skills/word-made-fire/SKILL.md). For social
captions, account checks and upload gotchas, use the
[Instagram publishing runbook](word-made-fire-instagram.md).

## Confirmed creative preferences

- Start small and iterate before making a full-song video. Use portrait **9:16**
  for Shorts/Reels.
- Use an active background and imagery tied to the actual song, not generic
  fire. Expressive typography and animation should support the lyrics rather
  than leave a static, unchanging font.
- Preserve approved cue boundaries when changing visuals. Generally good phrase
  timing does not make draft word-level timing approved; review it by listening.
- Make both the permanent Scripture reference and the sung-reference-chant
  display readable on a phone. **All public-facing Bible references use numeric
  notation**, such as `1 Corinthians 15:54-57`, never spelled-out book or verse
  numbers. Preserve the recording's original sung wording; change the display,
  not the audio. Pronunciation-oriented Suno input is not public display copy.
- Keep lyric text and numeric references typographically consistent within the
  chosen treatment: matching lettering, color/emphasis hierarchy and compatible
  motion. Do not switch to a different font/style for the Scripture reference.
- Group the song title and Scripture reference in one two-line header with
  shared typography, rather than separating them at opposite ends of the frame.
- Pair the actual logo with the words **Word Made Fire** in a **small,
  translucent lower-right watermark**; do not show the icon alone or place a
  large logo above the title. Keep both elements fairly small and clear of
  lyrics and platform UI/safe areas. Remove the source image's black matte only
  in a compositing derivative; do not redesign or recolor the logo or alter
  originals.

Use [the existing site logo](../static/assets/word-made-fire/optimized/poster.png),
derived from [the original](../static/assets/brand/word-made-fire.png).
The [optimized asset manifest](../static/assets/word-made-fire/optimized/manifest.json)
pins their provenance; [the image preparation script](../app/word-made-fire/prepare-images.cjs)
defines the site's derivatives. Record the source asset/hash and compositing
transformation with video artifacts; a video matte-removal derivative does not
replace the site's tracked assets.

## Sample-first workflow

1. **Verify inputs.** Obtain the actual approved recording and source lyrics.
   Record its Suno UUID/source URL, duration, source evidence and available
   delivery SHA-256; compare downloaded bytes with the pinned hash when available.
   Consult the [public media manifest](https://storage.googleapis.com/stoked-516418-word-made-fire-media/manifest.json)
   and repository [delivery records](../app/word-made-fire/delivery.json) and
   [original-export records](../app/word-made-fire/playback.json).
   Catalog request wording or translation is not a verified sung transcript.
   Preserve the original MP3 unchanged.
2. **Make a plain timing/readability study.** Listen to the actual recording and
   select a useful 15-25 second excerpt. Keep lyrics editable in a cue sidecar
   (for example JSON with `start`, `end`, `lines`) and separate caption layers
   (for example ASS). State whether times are recording-relative or
   excerpt-relative, and record the excerpt offset. Keep original sung wording
   and source evidence separate from numeric public-reference display text.
3. **Review draft alignment.** Local whisper.cpp speech recognition produced
   draft phrase/word timings in the prototype. It can miss vocals or hallucinate
   sung ad-libs. Check text against the recording and source evidence, then
   review boundaries by listening. Never label machine output a verified
   transcript or assume the recording uses the requested Bible translation.
4. **Compare a few visual treatments on the same excerpt.** Keep approved cues
   and the same encoded audio across variants so only visuals change. Generate
   imagery without baked-in generated words; captions remain independently
   editable. Prefer still/procedural motion before costly generated footage.
   Typography options include cinematic phrase reveal (italic serif,
   focus-to-sharp/drift), cumulative word-by-word build (condensed display
   lettering), and oversized anchor words. These are options, not a fixed font
   or animation requirement.
5. **Plan the whole song and test transitions before expanding.** After choosing
   a direction from the small comparisons, map background evolution or
   section-based scene changes across the recording's full duration. Plan how
   motion, imagery and emphasis develop through sections and repeated passages
   so the treatment remains effective beyond the successful clip. Do not assume
   a short sample can simply loop for the whole song or prescribe an unapproved
   scene sequence. Test planned transitions in a 45-60 second study before
   rendering the full song. Reuse approved timing; recheck word reveals,
   sustained text, transitions and reference chants rather than assuming longer
   output inherits approval.

## Tested tools and illustrative defaults

The successful local prototype used **FFmpeg**, original procedural graphics,
and measured broadband/bass RMS and onset envelopes for music-reactive motion.
Locate a working FFmpeg/ffprobe install with the needed codecs, caption/font
support, and a browser/player for listening and seek checks. Local whisper.cpp
and a compatible model are optional draft-alignment aids, not a prerequisite
for manual timing. Do not depend on one machine's installation paths.

Music responsiveness must come from measured audio features. An arbitrary
animation timer is not evidence that motion follows the beat.

Tested export defaults are **1080x1920, 30 fps, H.264/yuv420p + AAC MP4 with
fast-start**, previewed locally with byte-range support. These are starting
points, not additional user-mandated constraints. MP4 audio encoding is a
separate video export: it does not change the site's byte-preserving MP3
delivery/tagging invariants or justify re-encoding source/delivery MP3s.

Bebas Neue was obtained under the **SIL Open Font License**; retain the license
and required notices when bundling it. Georgia italic was another tested
treatment; availability does not establish redistribution rights. Check
recording, artwork, font and Scripture-translation permissions separately
before public/commercial release; checksums do not establish rights.

### Worked prototype: Death Swallowed Up

[Death Swallowed Up on Suno](https://suno.com/song/a6d81126-f152-4f1b-b696-98999dac5cb4)
has UUID `a6d81126-f152-4f1b-b696-98999dac5cb4` and is associated with
`1 Corinthians 15:54-57`. Comparisons used the same **20 seconds, recording
33.8-53.8 seconds**; this is this recording's example, not a universal timestamp.

The user initially liked embers/light but rejected the larger literal-flame
version. The chosen direction was **abstract darkness overcome by expanding
golden light**, moving shadow fragments and dust. This theme is specific to this
song, not a default for every passage. **Option #3, Anchor words, is the selected
treatment for this sample**, using oversized words such as God, victory and
Jesus Christ. Its numeric Scripture references must match the lyrics' condensed
lettering, color/emphasis hierarchy and compatible motion, including the
reference chant. Earlier comparisons used cinematic phrase reveal and
word-by-word build. Anchor words is not a required design for every future song,
and treatment selection is not final word-timing approval.

An illustrative watermark trial used a 96px mark at about 52% opacity near
`x=900, y=1690` on a 1080x1920 frame. Adjust size/position after phone-size and
platform-safe-area review, allowing room for the accompanying Word Made Fire
text; these coordinates are not locked requirements.

## Passage-preview and delivery lessons

- The owner approved the final visual treatments for eighteen distinct
  recordings. This does not establish human listening review or exact caption
  timing, and does not mean every social upload is published. Match by UUID:
  Worthy Is The Lamb has separate Theatrical (`63e55571-4e77-42ac-ac9c-00b1ab22ca14`)
  and Cinematic (`801c5fd5-df0a-42be-a9ff-6746918205e1`) recordings.
- Publication previews use meaningful **30-second** verses, promises or choruses,
  not energy-selected drops alone. Keep the source recording at its original
  speed and use authored lyrics supported by the recording; recognition output
  is evidence, not replacement copy. Record exact source-audio offsets. The
  shorter studies above describe iteration, not the current publication format.
- Whisper word attention, independent recognition passes and audio correlation
  help find drift or mismatched recordings. They are not human listening,
  verified translation or exact-karaoke approval; held-note releases remain
  approximate. Keep those qualifications in public review notes.
- Credit licensed filmed backgrounds and retain source/license evidence for
  every contributing shot. Glory of God uses both Misbaa eri and cottonbro
  studio footage; retain both source URLs. Distinguish original animation,
  upscaled source material and symbolic imagery from filmed or literal scenes.
- Deliver immutable checksum-named MP4/poster pairs in the existing GCS song
  directory, with full digest query strings. Use create-only generation fences;
  verify anonymous full-download hashes, MIME types and actual `206` byte-range
  bodies. Do not overwrite older objects, broaden permissions or upload native
  renders/source footage as delivery media.
- Website activation is a separate catalog change. When adding recordings,
  preserve the original six v2 entries and unrelated approved entries exactly;
  account for all eighteen UUIDs without title deduplication. Use the
  [catalog schema and player contract](word-made-fire-catalog.md#optional-videos).
- Verify actual encoded media, not just manifest shape: full decode, duration,
  dimensions, phone-size headers/lyrics, movement, playback, seeking and cue
  midpoints. Then check the deployed player for deferred media requests,
  audio/video mutual exclusion, unchanged audio URLs/queue/nonzero position,
  touch/keyboard activation, dialog focus return and responsive layout.
  Muted browser checks establish functional behavior, not audible lyric sync.

## Acceptance and handoff

- Inspect actual rendered frames at phone size: opening, sustained text and
  reference chant. Check contrast, margins, wrapping, large numeric references
  and typography consistent with the chosen lyric treatment, including
  lettering, color/emphasis hierarchy and motion. Check clean logo compositing.
  Confirm the lower-right watermark includes both
  the actual logo and readable Word Made Fire text, with both fairly small;
  account for target-platform overlays.
- Listen and validate cue bounds against the excerpt/duration, including draft
  word reveals. Require no ghost words before their word-build reveals.
- Use media inspection and a full decode to check duration, resolution and
  audio. Verify identical encoded audio across comparison variants, actual
  audio-driven responsiveness, and browser playback that starts and seeks.
  A completed render or muted playback does not prove synchronization.
- Report what was reviewed, approved cue boundaries, source/hash evidence,
  treatment/export settings and remaining text/timing/rights uncertainty.
  Retain editable cues, captions and provenance with the production artifacts.
- Keep large media, temporary conversions, binaries/models and session-specific
  artifacts outside Git. Do not commit local user paths, ephemeral preview URLs,
  credentials or copied lyrics. This guide adds no scripts, dependencies,
  samples or runtime changes.
