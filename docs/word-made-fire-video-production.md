# Word Made Fire music and lyric videos

Reusable workflow, preserving creative decisions and production lessons.
This is a production guide, not a renderer or a publication-status record.
For recording identity, delivery and rights conventions, read the
[catalog guide](word-made-fire-catalog.md); for new songs, use the
[Word Made Fire skill](../.agents/skills/word-made-fire/SKILL.md). For social
captions, account checks and upload gotchas, use the
[Instagram publishing runbook](word-made-fire-instagram.md).

## New playlist recordings: standing default

When a manual [playlist refresh](../.agents/skills/word-made-fire-playlist-refresh/SKILL.md)
finds a new distinct recording UUID, complete the website addition with both
the song and a **finished 30-second music-and-animated-lyric preview**. Prioritize
realistic scenic footage that fits the recording and passage. If no good scenic
fit is available, use real filmed fire, varying scenic settings and wide,
medium and close framing across recordings. Never reuse source footage across
recordings, including when replacing existing previews: different crops, trims,
speeds or grades of the same source do not make it new footage.

Use the sample-first process below to develop the preview, not as the final
delivery length or a requirement to make a full-song video. Select a meaningful
30-second passage or chorus at original recording speed; verify lyrics and cue
timing against that exact UUID and retain the recording-relative offset.
Preserve the numeric references, title/reference header, small lower-right
logo-and-Word Made Fire watermark, provenance and rights safeguards below.

Complete media acceptance, immutable MP4/poster hosting and the
[website video entry](word-made-fire-catalog.md#optional-videos), then follow the
playlist refresh's PR, checks, merge and deployed-player verification steps.
An audio-only addition, rough study or placeholder does not fulfill this
default; report any input, rights, review or hosting blocker explicitly.
This instruction adds no discovery schedule or automation and does not
authorize future Instagram posting. It does not replace existing approved
previews or the recording-specific fire decisions below.

## Confirmed creative preferences

- Start small and iterate before making a full-song video. Use portrait **9:16**
  for Shorts/Reels.
- Use an active background. For the website/local replacements below, the owner
  chose real filmed fire over abstract and food treatments, with varied scenery
  and framing. This decision supersedes the earlier
  preference against generic fire for the nine recordings listed below.
  Expressive typography and animation should support the lyrics rather than
  leave a static, unchanging font.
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
song, not a default for every passage. This is historical study context: the
owner subsequently explicitly chose fire for Death Swallowed Up too, replacing
its website preview's space-flight background, not its retained full-song video.
**Option #3, Anchor words, was selected for this sample**, using oversized words
such as God, victory and Jesus Christ. Its numeric Scripture references must
match the lyrics' condensed lettering, color/emphasis hierarchy and compatible motion, including the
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
  approximate. Keep methods and findings in the
  [production notes](../app/word-made-fire/video-production-notes.json) or
  production receipts. Tell viewers what to expect, for example: "Lyric captions
  follow phrases; individual words may not line up exactly."
- Credit licensed filmed backgrounds and retain source/license evidence for
  every contributing shot. The superseded Glory of God production used both
  Misbaa eri and cottonbro studio footage; preserve those historical artifacts
  with both source URLs, not as credits for its new fire preview. Distinguish
  original animation, upscaled source material and symbolic imagery from filmed
  or literal scenes.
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

### Website/local fire replacement decision (2026-12-13)

The owner's final direction is distinct real footage for every recording,
interesting scenic settings and varied fire framing, including an explicit
override of the previously retained Death Swallowed Up space animation. The
earlier three-background/repeated-footage proposal is superseded, not approved
for website activation. Only these nine website previews change. The other nine
previews, all full-song videos, original audio, recording UUIDs and authored
excerpt offsets remain unchanged. This decision does **not** authorize Instagram
changes or modify its publication journal.

| Recording UUID | Recording | Background |
| --- | --- | --- |
| `6e4fce44-cb9c-4bff-a420-250524b25be3` | Heart of Flesh | Medium blue-hour woodland campsite with tent and evening sky |
| `63e55571-4e77-42ac-ac9c-00b1ab22ca14` | Worthy Is the Lamb (Theatrical) | Wide mountain foothills, smaller foreground fire beneath ridge, trees and boulders |
| `1b813699-bbee-42e4-a2df-17d3a44079cc` | Glory of God | Medium rocky-ledge fire with golden hills behind it |
| `9eb6a528-01e5-47fd-bae3-7a885e8c7c98` | Pure & Faultless | Quiet gravel lakeshore, water and forest behind the fire |
| `f814a483-a16c-4887-a2a4-94ab11e40ed2` | Tomorrow's Wonders | Beach bonfire under an open sunset sky |
| `a6d81126-f152-4f1b-b696-98999dac5cb4` | Death Swallowed Up | Fire in snow |
| `12b65510-1346-47e6-8fab-801e06d13cc5` | I Will Be Their Possession | Close indoor hearth |
| `86a5364c-c589-4a0e-8605-7eb83da0f205` | The Prayer of a Righteous | Close flames and embers |
| `801c5fd5-df0a-42be-a9ff-6746918205e1` | Worthy Is The Lamb (Cinematic) | Wood fire beside a flowing forest stream |

Footage comes from Pexels under its [reuse license](https://www.pexels.com/license/),
which permits editing; do not imply creator endorsement or redistribute source
footage as stock. Precise source files and transformations:

| Background and creator | Source file SHA-256 | Composition |
| --- | --- | --- |
| [Woodland campsite, Okan Demiray](https://www.pexels.com/video/camping-adventure-by-the-campfire-in-nature-32151264/) | `7cdc45a10e066458a350df8a9a5486fad447b604357d242eb1563489084a88ef` | 1080x1920 source; starts at 0.5s, background speed 0.65x; brightness -0.025, saturation 0.94 |
| [Mountain foothills, Roman Pan](https://www.pexels.com/video/scenic-mountain-landscape-with-a-campfire-41078751/) | `24c18732ffdf75d5720547811e3ae238acf3763307ee97616a8478a1646486cf` | 2560x1440 source cropped/upscaled for portrait, cropX 0.65; starts at 0.3s, background speed 0.45x; brightness -0.025, saturation 0.94 |
| [Golden hillside, doğa babasi](https://www.pexels.com/video/a-campfire-in-the-middle-of-a-rocky-hill-19202441/) | `699d4679532adaabe602ef0cc7505a23354523608e188918614f84bc5c151ab9` | 2560x1440 source center-cropped/upscaled for portrait; starts at 0.3s, background speed 0.5x; brightness -0.025, saturation 0.9 |
| [Lakeshore, Thomas Svensson](https://www.pexels.com/video/cozy-campfire-by-a-lakeside-with-autumn-vibes-34931262/) | `513a5b66a8d75b29a396c9288e03f5d44126edf61fe7d136105146abe1812d98` | 1080x1920 source; starts at 0.25s, background speed 0.5x; brightness -0.035, saturation 0.9 |
| [Beach sunset, Soly Moses](https://www.pexels.com/video/serene-beach-bonfire-at-sunset-34495364/) | `bc70f041667582ab4a6f140be1c6b52f0abb4ba3f18e6416800d3dadb66cb1f8` | 1440x2560 source; starts at 3s, background speed 1x; brightness -0.025, saturation 0.9 |
| [Indoor hearth, Mikhail Nilov](https://www.pexels.com/video/a-fire-is-burning-in-a-fireplace-with-logs-6507518/) | `c1fa1c7ed9ae38fbb9978307adb85eb8b8a66c861381b8b6d571d1ac67375e07` | 1920x1080 source center-cropped/upscaled for portrait; starts at 0.2s, background speed 0.6x; brightness -0.04, saturation 0.92 |
| [Fire in snow, Dmitry Marchenkov](https://www.pexels.com/video/campfire-burning-in-winter-11020375/) | `192faf0366fdb02b4c1c45eb77660ac9a7543cb0e7ce8b622bb13664575bcac8` | 1080x1920 source; starts at 2s, background speed 1x; brightness -0.025, saturation 0.88 |
| [Flames and embers, K](https://www.pexels.com/video/a-slow-motion-shot-of-woods-burning-4108546/) | `d28afaa473d8468d9392ab66035eb688ee7409e98632f0e6268ed067c0bcd763` | 1920x1080 source center-cropped/upscaled for portrait; starts at 0s, background speed 1x; brightness -0.045, saturation 0.94 |
| [Forest stream, K](https://www.pexels.com/video/campfire-by-a-tranquil-forest-stream-31236187/) | `ba0b8dc535d52374306da3727a8b1784dc72b48b8da2da9a9d6d5aab57925072` | 1440x2560 source; starts at 0.5s, background speed 0.85x; brightness -0.025, saturation 0.9 |

Each [catalog source URL](../app/word-made-fire/videos.json) identifies a
different Pexels video. The 2026-12-13 set had eighteen recordings and eighteen
distinct source video IDs; all nine replacement raw-source hashes above are
distinct too. Neither the
original three-source proposal nor the intermediate setting selections are the
final catalog; their immutable delivery objects remain preserved but inactive.

The 30-second backgrounds do not loop. Final captioned composites are
1080x1920, 24 fps and 720 frames, with matching posters and readability shading
including the lower watermark and bright scenic headers. The production receipts
verify full decode, unchanged authored ASS caption hashes, and identical AAC packets **and PTS/DTS**
against each exact previously deployed composite. They establish retained
alignment, not new human listening or exact-karaoke approval. Background speed
changes do not change recording speed. Public preview/poster hashes and source
links are pinned per UUID in [the catalog](../app/word-made-fire/videos.json).
Old immutable objects remain available for rollback; only new final edited
delivery pairs are published, never source footage or background masters.

## New-playlist scenic previews (2026-12-14)

The two added recording UUIDs use different realistic scenic sources, also
absent from the prior footage ledger and committed video-catalog history.
Both preserve original recording speed, cream/gold animated phrase captions,
the grouped numeric-reference/title header and the small lower-right
logo-and-Word Made Fire mark. Existing recordings and previews are unchanged.

| Recording | Footage and source SHA-256 | Treatment |
| --- | --- | --- |
| Out of Darkness (`0d2c3356-fc12-4119-93b7-841453923321`), 1 Peter 2:9-10 | [Sun rays in the forest, Matthias Groeneveld / Pexels](https://www.pexels.com/video/sun-rays-in-the-forest-5692323/), `5c3e838cce7dba2f38fff133c5f4ad17c3729f5204139896d3144249997db67c` | 1920x1080 landscape source center-cropped/upscaled for portrait; footage starts at 0.25s, visual speed 1x. Recording excerpt starts at 11s. |
| I Want to Know Christ (`926d7fcf-8590-44f5-a639-89bf44c48953`), Philippians 3:7-11 | [Mountain forest walk, VENTARA FILMS / Pexels](https://www.pexels.com/video/scenic-hiking-adventure-in-mountain-forest-34292668/), `38946b309dda3fc0c6386da30c778771f1bc4b222acd7d314b658a3aed737a36` | 1440x2560 portrait source downscaled; footage starts at 0.25s, visual speed 1x. Recording excerpt starts at 61.35s. Illustrative scenery, not a literal biblical scene or endorsement. |

[Pexels reuse terms](https://www.pexels.com/license/) were read on 2026-12-14;
the edited composites retain visible creator credit and direct source/license
links in Video info. Source footage and intermediate masters are not hosted
as delivery files.

The 30-second composites use 1080x1920, 24 fps and 720 frames. Production
receipts retain editable source-relative phrase cues, caption and source hashes,
full decode, original-excerpt PCM correlation and preserved prepared AAC
packets. Full-recording and wider-context speech-model evidence were compared;
collapsed repeated-phrase output and invalid attention anchors were rejected,
not counted as independent timing proof. Sustained-note boundaries remain
approximate; this is not human listening approval or exact karaoke timing.
The high-detail mountain source initially exceeded the 64 MiB delivery budget;
that candidate was rejected, not published. Its final encode uses CRF 23 with
an 8 Mbps VBV ceiling/16 Mb buffer and retains byte-identical authored captions
and prepared AAC packets. Measure delivered size rather than assuming a CRF
value limits bitrate.
The [video catalog](../app/word-made-fire/videos.json) pins delivered MP4/poster
hashes and the [tracking matrix](word-made-fire-tracking.md) records actual
website and Instagram states separately.

## New playlist scenic previews, 2026-12-23

The filmed additions retain the established portrait lyric treatment and use
different sources. Withstand Him completes the batch with the separately
approved AI imagery treatment described below. The
[tracking matrix](word-made-fire-tracking.md) distinguishes website availability
from verified Instagram publication.

| Recording UUID | Footage and credit | Visual transformation |
| --- | --- | --- |
| `3a7caf2e-9cd0-49b9-8265-3197a2b23391` | [Gothic church interior, mohcen cherifi / Pexels, 35488409](https://www.pexels.com/video/interior-view-of-gothic-cathedral-ceiling-35488409/) | Native portrait, reversed camera direction for the approved upward movement, 0.38x visual speed |
| `dc200149-f5db-46ae-8060-83c4b1451e92` | [Campfire gathering, Ovais Ibn farooq / Pexels, 29897962](https://www.pexels.com/video/cozy-forest-campfire-gathering-at-dusk-29897962/) | Portrait, 0.65x visual speed and repeated footage |
| `bff044ab-aeab-4da6-af09-b8bca0cfe660` | [Coastal walk, Yuliya Duzhaya / Pexels, 37569079](https://www.pexels.com/video/walking-to-the-sea-beach-pathway-adventure-37569079/) | Portrait, 0.54x visual speed; illustrative scenery, no endorsement implied |
| `d18410a9-0440-4a63-8cc7-058376ea4c6e` | [Green gorge waterfall, Ali ÖZDEMİR / Pexels, 39506007](https://www.pexels.com/video/serene-waterfall-in-lush-green-gorge-39506007/) | Native portrait, 0.6x visual speed |

These sources use the [Pexels license](https://www.pexels.com/license/);
modification is permitted, without implying endorsement. Each source was
checked against the historical footage ledger, including the December 14
additions. Playback-rate changes apply only to imagery, never the recordings.
Public MP4/poster digests and recording-relative excerpt offsets belong in the
[video catalog](../app/word-made-fire/videos.json); source-file hashes, editable
cues, alignment evidence, full-decode reports and immutable publication
receipts stay with the production artifacts.

Phrase reveals use recording-specific speech-model anchors and authored
source wording, not a generic timer presented as beat synchronization.
Sustained releases remain approximate. Model comparisons and unresolved
translation/timing qualifications belong in the UUID-keyed
[production notes](../app/word-made-fire/video-production-notes.json), not public
descriptions. No human listening or exact karaoke approval is claimed.

Withstand Him (`e33744f2-fd3c-4ff2-98d2-df03ca4c55c2`) is an
owner-approved exception to the filmed-source direction: AI-generated scene,
cage and lion images, animated locally as layers with procedural embers.
The owner approved the exact final MP4 for website and Instagram, replacing
the earlier filmed-walking-lion requirement. It is not filmed footage and
does not use a Pexels source or videographer credit. Its visible credit is
`AI-generated imagery.` The resting-zoo-lion and waves comparisons, and both
procedural animation studies, remain unselected and inactive.
The preview preserves the original-speed 68–98s excerpt and byte-identical
prepared AAC packets. Authored cue text and times are unchanged; lyric
placement moved upward. Automated timing evidence is not human listening
approval or exact karaoke synchronization. The existing full-song audio,
cloud manifest and all previously active recordings remain unchanged.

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
