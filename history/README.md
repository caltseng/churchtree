# History content

All curated historical inputs live under this directory:

- `denominations/sets/<set>/` contains denomination graph records and optional
  set-local sources/citations; shared evidence is in `denominations/common/`.
- `countries/<country>/` contains editorial country chronologies and related
  reading material.
- `westminster/` contains the historical confession, Scripture proofs, study
  content, and catechism texts.
- `us-denominations/` contains the cited survey excerpts used by that explorer.

History JSON is the canonical record of facts, sources, and citations. Keep
unresolved research questions and gaps in `research/`, not in the curated data.
Research packets, audits, and open research notes are kept separately in
[`../research/`](../research/README.md); they are not build inputs unless
explicitly promoted into this directory. Static site assets and unlisted sites
live in [`../static/`](../static/README.md). Application code and build tooling
live in [`../app/`](../app/README.md).

The site build discovers every denomination set and writes the generated
`dist/data/data.js` bundle. Run `npm run build` (`app/scripts/build-site.cjs`)
and validate the artifact with
`node app/scripts/validate-data.cjs dist/data/data.js`. Generated bundles are
not edited by hand. Build discovery is not permission to import unreviewed or
malformed data.

The Church History catalog contains 94 nodes across 20 sets and displays 92.
The Latter-day Saints and Jehovah’s Witnesses profiles remain in the public
bundle. Coverage remains incomplete. Read the
[historical coverage standard](../docs/spec/historical-coverage-standard.md)
and [open data gaps](../research/denominations/data-gaps.md). A citation's
presence, a populated profile, and a passing build establish different things.
Missing nodes, unsupported causes, ambiguous date bases, and exceptions remain
visible in the research workflow.
