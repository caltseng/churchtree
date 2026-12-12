# Unlisted standalone sites

The normal build copies the runtime directories registered in `sites.json` verbatim
to `/pink/` and `/missions/`. These are public direct URLs, not private or authenticated
sites. Source HTML includes `noindex, nofollow` and the canonical URL for its public route.
Keep only public runtime files in the registered directories; the publisher rejects
hidden entries, symlinks and unsupported file extensions. Use lowercase extensions.
They are deliberately absent from `site.config.json` discovery lists, shared
navigation, backend search data and any sitemap. Do not disallow crawling in
robots.txt: crawlers need to fetch the pages to see `noindex`.

## Authoritative sources

Pink's final selected Bright Futures design was preserved at churchtree commit
`395a6d4b0b4d61abc7c37c760a6915833f2ea1c6`, on
`codex/pink-foundation-prototype`. PR #147 deliberately removed the prototypes from
main; this publication recovers only the selected runtime, not that removal's
other context, development server, CDP verifier, comparison gallery or Playground.
The source archive retains the full editorial audit and image provenance.
`foundation-content.js` retains per-record sources, author bylines, image credits,
historical qualifiers and the final first-person voice edits from PR #130.
Natural Earth and Bootstrap Icons attribution stays with the runtime.

`futures.html` becomes `pink/index.html`. Only the comparison bars and concept
title are removed. The reader's home links use `./`; photos, content records, CSS,
flower and slideshow are preserved.

The missions profile is `missions.html` and its directly referenced runtime assets
from `caltseng/caleb_tseng_home` commit
`4fcee0594fef0f1f8202343ea412e28ac435511d`. No other personal pages/assets are
published. Its source repository is unchanged. The page becomes
`missions/index.html`; its two view links stay local, and existing personal-site
links resolve to the original `https://calebtseng.com/profile/` rather than a
nonexistent Main Branch profile. The source canonical points to the new URL.
Copy, chapter order, photo, flags, animation and pinned Babylon.js script with SRI
are preserved.

When refreshing a snapshot, copy runtime files byte-for-byte from the new pinned
revision and reapply only the documented route and metadata adaptations. Update the
provenance revision in `sites.json`.
Prettier and Git line-ending conversion are disabled for the snapshots. The
standalone verifier checks that published files match the vendored bytes.

Run `npm run build`, `npm run check` and `npm run test:standalone`. The browser
check can also target the real deployment with
`node app/standalone/test-standalone.cjs https://main-branch.com`.
