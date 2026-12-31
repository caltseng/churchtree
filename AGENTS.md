# Repository instructions

- Before starting a task, check for a matching skill in `.agents/skills/<name>/SKILL.md` and follow it; if your runtime does not discover repo skills automatically, read the matching file directly.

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
- Put the page name (the only `h1`) beside Main Branch in the site header. No separate title band and no tagline: remove HISTORY · IDEAS · SOURCES. As the owner put it: "Let's merge headers."
- Update source templates/builders so branding survives a rebuild. Church History uses `app/templates/church-history.html`; keep the hand-authored logo studies tracked.

## Citations and attribution

- Cite substantive historical claims and visualized data, preferring primary sources. End the supporting sentence or line with a visible numbered link to the source, not a separate line or a "Source:" label. Identify the source in the marker's accessible name and keep full credit and provenance in the numbered source list. This includes briefings, chart details, previews and lists.
- When displaying sourced data, identify the publisher, measure, population or denominator, publication date and reference period as applicable. Show meaningful rounding, thresholds, missing values and coverage limits. Link to the applicable questionnaire, methods or classification when they affect interpretation.
- Preserve row-level or section-level provenance with a precise source locator. Document transformations and calculations so a reviewer can reproduce the result. Verify reuse terms and carry through required attribution, notices and permissions in the generated output.
- Make source links, credit and caveats available to keyboard and screen-reader users. Check that they appear in the generated page and remain available at each relevant level of interaction.

## Concise copy and disclosures

- No filler on the surface: move instructions, captions that restate the controls and methodology notes to Help, Info or Key. Keep a page description only if it states facts the view does not show.
- Show one short update note per briefing or record, using the single latest applicable update date documented for that content (for prayer globe briefings, see [Freshness](docs/prayer-globe.md#freshness)). Keep review history in source data, not in per-section check stamps or researched/reviewed pairs.
- Collapse secondary attribution, methodology, notices and disclaimer detail behind a clearly labelled Info or disclosure control, especially in drill-down and terminal views. Use a native or equally accessible control that works by keyboard, announces its purpose to screen readers and keeps focus in a sensible place.
- Keep these visible: legally required attribution, a compact source credit or direct source link near substantive claims and data, and caveats critical to reading a chart correctly, such as thresholds, missing values and incomplete coverage.
- Collapse supporting detail instead of silently deleting provenance or hiding essential qualifications. Delete a disclaimer only if it is unnecessary; do not keep every disclaimer by default.

## Explorer and site controls

- Apply the [Main Branch design language](docs/design-language.md#page-layout) to every UI change. Below the merged header, use at most one compact L2 toolbar with consistent height, spacing and control style across pages: view switcher, then search and filters, then actions (such as Info and Share). No titles or descriptions in this row.
- Give the chart, globe or reader the viewport: all chrome above it should take about 15% of desktop viewport height at most. Prioritize the graph in narrow portrait and short landscape. Use spare room for data: expand clusters when they fit, size lanes to their content and open at the data extent.
- No chart footers or picker/chip rows. Keep playback, Key, lists, Help and notes behind compact toolbar buttons. Prefer direct manipulation: a clickable lane label isolates that lane, with a visible way to clear the filter.
- Use one view switcher, one control per purpose and one date range label with one format. Never give two controls on the same surface the same label. Keep controls about 32 px tall on desktop and in the same row; phones keep at least 44 px hit areas without visually enlarging controls.
- Repin only after `npm run test:graphiti-history` passes on the rebuilt site. Prefer merged Graphiti revisions with a passing production-scale Chromium benchmark (Scenario N). Keep the all-branches calendar on one continuous axis at desktop and phone widths; the real-data check limits initial tasks to 300 ms, active background/card drag tasks to 50 ms and zoom input-to-frame latency to 100 ms.
- Prefer icons for buttons when their purpose is obvious; otherwise show a label. Provide accessible names, visible keyboard focus and useful tooltips. Give paired controls matching treatments, such as mirrored Earlier and Later arrows. Put Settings in the site menu, with Appearance under Settings.
- Default the explorer to all branches in the proportional calendar; keep the relationship view selectable. Every ChurchTree timeline graph, including Trace ancestry, uses the shared Graphiti timeline: drill-downs filter that timeline rather than switching renderers, keep a visible way back and survive in the URL. Preserve the user's filters, date range, and zoom when they inspect details and return to the graph.
- Let the URL drive rendering: live navigation, Back/Forward and a fresh load of the same URL must show the same view, chapter, record, evidence and link notices. Review against the [navigation plan's prevention check](docs/architecture/navigation-content-charts.md#prevention-check).
- Place cards at their true starts. Collapse collisions at the earliest member's start; reveal members on zoom when they fit at their own dates. Rule 8a: name each cluster for its sourced era when all members fit, otherwise name it meaningfully from members (names that fit, a shared stem, or representative members). Never use a bare count, lane title, or lane plus count; a count may follow a meaningful name.
- Format visible date ranges at their recorded precision with an unspaced en dash: `1814–1846`, `1935–now`, `1517–?`. Apply to cards, details, lists and search, not unrelated prose.
- Follow [Graphiti's chart UI guidance](https://github.com/caltseng/graphiti/blob/main/docs/design/ui-guidance.md) for chart behavior. Fix shared chart behavior in Graphiti first, propagate the verified revision to Main Branch and keep the affected requirements current.
- For UI changes, compare before/after screenshots in real browsers with production-scale data and visible, native scrollbars: 1440x900, 1227x870 at 1.5 scale and phone width. Include the screenshots in the PR and confirm the new chart is at least as clear as the old one. Measure visible content in every frame, scroll position and vertical space, not just long tasks. Check both timeline orientations in narrow portrait and short landscape, touch access, keyboard focus visibility and order, and that opening details preserves the view.

> This default view is too packed. Also, the boxes don't actually align with their timelines. I want the timeline to be true and boxes should just be collapsed together that only reveal on zoom in if that is relevant. For example, American Baptist is 1907 but lines up with 1600. Also, I've still asked you to remove the "to ongoing". Replace it with "1935-now" to make it more compact.
>
> The thing for clusters is that they should be named and not have a meaningless "4 items" or soemthing like that. Make sure this is also recorded.
>
> Even "Germany - 9 bodies" isn't meaningful because it's in the germany swimlane so it's obvoius. It should actulaly be a meaningful representation of the era if possible.
>
> clulster names might need to be generated. so there might still be a data thing.

## Word Made Fire

- Owner-approved exception to the merged-header rule: keep "Ancient words. Fresh beats." inside the animated header. Keep the project description in Info, and link to the Suno Bible playlist with an icon beside Instagram in the header. Keep the shared page title, controls and song list compact.
- Identify recordings by UUID, never by title alone. Follow the [playlist refresh skill](.agents/skills/word-made-fire-playlist-refresh/SKILL.md) and the [production](docs/word-made-fire-video-production.md), [catalog](docs/word-made-fire-catalog.md), and [Instagram publishing](docs/word-made-fire-instagram.md) guides.
