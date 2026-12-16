# Word Made Fire Instagram publishing

Durable AI/operator notes, not a publication journal or proof of completed
uploads. Read the [production guide](word-made-fire-video-production.md) and
[catalog guide](word-made-fire-catalog.md) for recording identity and provenance.

## Copy and scope

- Keep captions restrained: song title, numeric Scripture reference,
  `https://main-branch.com/word-made-fire/`, and applicable footage credit.
  Do not include "30-second", production descriptions, motivational stock copy
  or save/share engagement bait. These are Word Made Fire preferences, not
  universal caption rules; website duration labels remain a separate concern.
- All eighteen distinct recordings were approved for upload with their final
  visual treatments. Authorization is not publication evidence. Never infer
  that the full set is published from a batch's intent or completion count.
- Track each recording by UUID and actual file identity, not title alone.
  Theatrical and Cinematic Worthy Is The Lamb are separate recordings. Preserve
  required footage credits, including both Glory of God creators/sources.

## Account and interaction boundaries

- An isolated agent browser (such as the Copilot app canvas) has a separate
  sign-in from desktop Chrome. Verify the active posting account in the upload
  flow; the profile being viewed and its URL do not establish which account
  will publish. Switch linked accounts through the ordinary UI when needed.
- Prefer an isolated agent browser to avoid interrupting desktop work. Discover
  its current capabilities: navigation/click/type/evaluate do not imply native
  file-upload support. When upload is unavailable there, use the normal Windows
  file picker for the intended local file. A page-context attempt to fetch GCS
  video failed under browser restrictions; do not bypass login, CORS or browser
  protections.
- For any browser step in this runbook, without an isolated browser, use the
  owner's signed-in desktop browser only with their approval; otherwise report
  the step as unsupported and ask the owner through the runtime's normal
  question channel (Needs-you under Phalanx).
- Never collect cookies, passwords or tokens, or use private endpoints. Do not
  persist browser/auth data, local paths, window/process IDs or coordinates in
  the repository.

## Upload checklist

1. Use the normal creation UI and select the intended recording's MP4. Choose
   portrait **9:16**, preserve the original trim/audio and select its matching
   branded JPG cover. Do not substitute a similarly titled recording or an
   older study.
2. Verify the active account and caption. Explicitly enable AI disclosure and
   leave personal Facebook cross-posting **off**. Wait for asynchronous UI
   transitions, then read the toggles again; same-call reads can be stale.
3. Before Share, record the UUID, video/cover hash or immutable identity, caption
   and intended account in a private per-recording publication journal. Maintain
   pending/in-flight/confirmed status and save the real permalink when available.
   Keep this transient journal and production media outside Git.
4. Share once. Wait for the actual **Your reel has been shared** confirmation or
   verify the actual public permalink. Do not retry an uncertain/in-flight Share
   or reupload an already published reel. Reconcile against published posts
   before deciding whether a retry is safe.
5. Re-read the final published caption and account. A closed dialog, an apparent
   successful input call or text visible in an editor is not persistence proof.

## Caption editor gotchas

Instagram's Lexical editor may reset or fail to save after DOM/UIA `SetValue`,
browser typing or `execCommand`, even when the call appears successful.

The verified recovery route was real input in the actual browser field: locate
its live accessibility bounds, click natively, verify keyboard focus belongs to
that field (not the agent runtime's own message input, such as the Copilot app
composer), type, press **Tab** to trigger trusted blur, wait for updates, then
click **Done**. Reopen or read the published caption to confirm persistence.
Without an isolated browser, do this in the owner's signed-in desktop browser
only with their approval; otherwise report the step as unsupported and ask the
owner through the runtime's normal question channel.

Do not hardcode a window handle, PID or coordinate. Re-discover the live target
for every interaction. Desktop input requires foreground focus and can disrupt
the user; do not steal unrelated browser focus or type when the target is
uncertain. A missing safe input/upload capability is a blocker to report, not a
reason to bypass browser boundaries.

## Profile text and links

Instagram bio text has a 150-character limit. The web UI states that external
clickable website links can only be edited in the mobile app. A full listening
URL in bio text is possible, but is **not** a clickable website-field link.
Verify saved public text rather than assuming an edit persisted; do not describe
a text-only URL as a configured website link.
