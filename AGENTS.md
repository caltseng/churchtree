# Repository instructions

## Deliver changes through pull requests

- Implement changes on a descriptive topic branch, not directly on `main`. No runtime-specific prefix is required; keep any prefix your tool already created.
- A task that changes repository files is not finished with a local commit. Commit the relevant work, push the branch to GitHub, and create a pull request targeting `main` before reporting completion. This is the default workflow and does not require a separate user request to push or open a PR.
- If an open PR already covers the current branch and task, push the new commits to that PR and update its title or description to reflect the resulting scope. Do not create a duplicate PR for the same branch.
- Keep unrelated tasks in separate branches and PRs. In this shared checkout, inspect the current branch, working tree and existing PR before making changes; preserve other chats' work and stage only the files belonging to the task.
- Run checks appropriate to the changes and include their results and material limitations in the PR description. Inspect generated output when changing page generators; commit source templates/builders, not generated pages or bundles. Run `npm run build` before serving or testing the generated `dist/` site.
- Verify that the remote PR head includes the final local commit. Report the PR link, commit and validation status in the final response. Clearly disclose any failure to push or create/update the PR; never imply local-only work is available for review or deployed.
- A commit, a pushed branch, an open PR, a merge and a production deployment are different states. Describe the actual verified state. Follow the repository's existing protected-branch and CI rules for merging and deployment.

## Main Branch identity

- The public website is named **Main Branch**, at `main-branch.com`.
- The selected logo is Woodland solid, the side-graft mark: `static/assets/brand/logos/main-branch.svg`. The horizontal asset is `static/assets/brand/logos/main-branch-wordmark.svg`.
- Preserve its three fixed colors: bark `#9B7555`, leaf `#6E9D50`, straw `#D6B579`. Use `app/shared/brand.css` for page lockups, with accessible text and a link home.
- Update source templates/builders so branding survives a rebuild. Church History uses `app/templates/church-history.html`; keep the hand-authored logo studies tracked.

## Citations and attribution

- Cite the sources for substantive historical claims and for data displayed in visualizations. Prefer primary sources where available. Place visible credit and a direct source link near the relevant claim, section, chart or drill-down. A bibliography can supplement these citations.
- When displaying sourced data, identify the publisher, measure, population or denominator, publication date and reference period as applicable. Show meaningful rounding, thresholds, missing values and coverage limits. Link to the applicable questionnaire, methods or classification when they affect interpretation.
- Preserve row-level or section-level provenance with a precise source locator. Document transformations and calculations so a reviewer can reproduce the result. Verify reuse terms and carry through required attribution, notices and permissions in the generated output.
- Make source links, credit and caveats available to keyboard and screen-reader users. Check that they appear in the generated page and remain available at each relevant level of interaction.

## Concise copy and disclosures

- Keep UI copy short. Remove text that repeats nearby labels, restates the chart or adds no needed information.
- Collapse secondary attribution, methodology, notices and disclaimer detail behind a clearly labelled Info or disclosure control, especially in drill-down and terminal views. Use a native or equally accessible control that works by keyboard, announces its purpose to screen readers and keeps focus in a sensible place.
- Keep these visible: legally required attribution, a compact source credit or direct source link near substantive claims and data, and caveats critical to reading a chart correctly, such as thresholds, missing values and incomplete coverage.
- Collapse supporting detail instead of silently deleting provenance or hiding essential qualifications. Delete a disclaimer only if it is unnecessary; do not keep every disclaimer by default.

## Explorer and site controls

- Default UI buttons to icons instead of visible words. Give every icon button an accessible name, a discoverable tooltip where useful, visible keyboard focus, and an easy-to-use touch target.
- Use one compact explorer header for Search, Filters, and Info. Put Settings in the hamburger menu across the site, with Appearance under Settings.
- Remove headings that repeat nearby labels. Keep labels and controls compact, especially in mobile filters, while keeping touch targets easy to use. Give paired controls matching visual treatments, such as mirrored arrows for Earlier and Later.
- Give the graph priority in narrow portrait and short landscape layouts. Move lower-priority legend content below the initial view when it frees useful graph space. Integrate explanatory context into the timeline when a separate section would crowd the graph.
- Default the explorer to all branches in the proportional calendar; keep the relationship view and Compact lineage selectable. Preserve the user's filters, date range, and zoom when they inspect details and return to the graph.
- Browser-test both vertical and horizontal timeline modes in narrow mobile portrait and short landscape. Check how much graph is visible on load, whether header and filter controls are usable by touch, and whether opening details preserves the view. Also check desktop layout and keyboard access, including focus visibility and order.

## Word Made Fire

- Before video or publishing work, read the [production guide](docs/word-made-fire-video-production.md), [catalog guide](docs/word-made-fire-catalog.md), and [Instagram publishing runbook](docs/word-made-fire-instagram.md). They preserve recording identity, media verification, restrained caption preferences, account/input gotchas and publication confirmation rules.
- When a [playlist refresh](.agents/skills/word-made-fire-playlist-refresh/SKILL.md) discovers a new recording UUID, the default deliverable is the song **and a finished 30-second music-and-animated-lyric preview on the website**, not an audio-only addition. Prioritize fitting realistic scenic footage; if no good scenic fit is available, use real filmed fire with varied scenic settings and wide, medium and close framing across recordings. Never reuse source footage across recordings; crops, trims, speeds or grades do not make a new source. Follow the [new-recording workflow](docs/word-made-fire-video-production.md#new-playlist-recordings-standing-default) and existing quality, rights and publishing safeguards; report blockers rather than publishing placeholders. This is a default for manual refreshes, not scheduled discovery or authorization for future Instagram posts.
- Use recording UUIDs, never titles alone: the Theatrical and Cinematic Worthy Is The Lamb recordings are distinct. Keep audio primary; adding previews must not change existing recordings or unrelated approved video entries.
