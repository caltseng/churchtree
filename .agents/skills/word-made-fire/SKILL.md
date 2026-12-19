---
name: word-made-fire
description: Turn a supplied Bible passage and musical inspiration into Suno Custom Mode lyrics and a compact style prompt for catchy, Scripture-accurate memorization songs. Use for Bible verse songs, Scripture music, and Word Made Fire requests.
---

# Word Made Fire

Create genuinely compelling music whose lyrics are Scripture, not educational music disguised with a cool beat. Balance musical excellence with accurate Bible memorization.

For adding or correcting published recordings, see the
[catalog editing guide](../../../docs/word-made-fire-catalog.md).
For videos using an approved recording, see the
[video production guide](../../../docs/word-made-fire-video-production.md).

Public copy (liner notes, captions, video details) shows at most one plain `Last updated <date>`; keep verification-status disclaimers, research, check, or review stamps, and method notes in internal records only.

## Inputs

- Bible passage, preferably exact text, reference, and translation.
- Musical genre, artist, song, or production descriptors.
- Optional vocal configuration, mood, emphasis, and arrangement requests.

Use the supplied text as authoritative. Strip verse numbers, footnote markers, links, and formatting artifacts. Do not silently change translations or fill in omitted portions. If only a reference is supplied, obtain the requested translation where available and permitted, or ask for the text. If the supplied reference conflicts with the text, flag the discrepancy.

## Lyrics

1. Identify the natural hook, emotional arc, rhythmic phrases, and climax of the passage.
2. Arrange the words into genre-appropriate sections using concise bracketed Suno tags, such as [Verse - intimate melody], [Pre-Chorus - rising tension], [Chorus - soaring vocals], [Bridge], and [End].
3. Preserve the exact Scripture words. Include the complete supplied passage in its original sequence at least once, allowing intentional repetitions between phrases. Do not omit words, paraphrase, or invent connecting lyrics, ad-libs, or filler.
4. Be creative with repetition. Repeat individual lines, pairs of lines, or a memorable chorus before moving on. Do not mechanically repeat the entire passage each time. Establish hooks early, introduce contrast, and return to the hook for a satisfying payoff. Keep repeated melodic phrases recognizable.
5. Include the Bible reference as a memorable sung or rhythmic hook, usually at the beginning and end and optionally between sections. Spell numbers out as they should be pronounced (e.g., Second Corinthians twelve, nine). Do not sing verse numbers or translation abbreviations unless requested.
6. Aim for 90–120 seconds. Short passages can support several repetitions; longer passages may need only one full traversal and selected hooks. There is no lyrics character limit. Avoid unnecessary instrumental sections, excessive repetitions, and extended intros/outros. Use a decisive ending.
7. Honor vocal instructions exactly. Single lead means no alternating singers, duets, group chants, or choir unless requested. No rap means fully sung delivery. These are per-song choices, not universal defaults.

## Style prompt

Write a standalone Suno style prompt of fewer than 900 characters, including spaces. Describe the musical characteristics of the requested inspiration rather than relying on artist or song names. Use concrete descriptors for genre, tempo (when useful), bass, drums, instrumentation, vocal timbre and delivery, melodic shape, emotional arc, and production. Prefer prominent bass and punchy beats where compatible with the requested style. Avoid generic worship or educational aesthetics unless requested.

Specify the signature musical moment when useful: a bass drop, soaring vocal climax, rhythmic hook, or other genre-appropriate payoff. Do not force a bass drop into every genre. For a Golden-inspired solo vocal track, for example, emphasize cinematic synth-pop, shimmering synths, driving dance drums, intimate lower-register verses, ascending pre-choruses, and soaring high-register belting rather than rap or instrumental drops.

Include compact constraints: 90–120 seconds, tight arrangement, clear pronunciation, consistent recurring melodies, memorable reference hook, exact Scripture wording, no extra lyrics or ad-libs. Include requested vocal restrictions. Count characters and shorten if necessary.

## Output

Return two complete, separately copyable blocks:

1. **Suno lyrics — [reference and translation]**: the complete arranged lyrics with section tags.
2. **Suno style prompt**: the standalone prompt under 900 characters.

Optionally include a short, separately copyable Exclude styles field and a suggested song title drawn from the passage. Briefly explain the signature musical choice only if useful. Do not repeat the prompt in prose.

## Quality check

Before responding, verify that all supplied Scripture words appear in sequence at least once (ignoring deliberate repetitions, section tags, and reference hooks), that no unapproved words are sung, that the reference is correct, that the arrangement is musically varied, that vocal constraints are honored, and that the style prompt is under 900 characters. Estimate whether the arrangement can fit two minutes; trim repetition if necessary. Suno may not obey duration, diction, or lyric instructions perfectly, so do not guarantee the generated result. If publishing commercially, check translation permissions separately when relevant.
