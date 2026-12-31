# Design language

Interface palettes are Parchment (default), Slate and Ink. Choose one under
**Site menu → Settings → Appearance**; the browser remembers it locally
(`churchtree.theme`) and **Reset to Parchment** clears it. The logo is fixed
(see the [logo record](../static/assets/brand/logos/README.md)); palettes never recolor it.

## Theme contract

- Load `/shared/theme.css` before a page's own stylesheet, then optionally `/shared/theme.js`
  synchronously in the head to apply the saved choice before paint. Nested pages
  use relative paths.
- `theme.css` is the single source of semantic roles (`--ct-*`) and palette
  values. Use `var(--ct-ROLE)` in CSS and SVG attributes; never copy literal
  palette colors into a page. Roles name meaning, not hue; add a role only when
  no existing one fits, and define it in every palette with `color-scheme`.
- Color is never the only signal: keep labels, selection outlines, dashed mixed
  relationships and a separately visible focus ring. Relationship colors keep the
  same meaning in every palette.
- Before renaming or removing a role, check the explorer and reader consumers.

## Graph rendering

Follow [Graphiti's chart UI guidance](https://github.com/caltseng/graphiti/blob/main/docs/design/ui-guidance.md)
for shared chart behavior. Main Branch must preserve one continuous chart, without split panels
or repeated axes, and one scrollbar, without same-axis nesting or a native time-axis scrollbar.
Use direct pan and zoom: the chart follows the pointer, dragging works anywhere (including on
cards), and content stays drawn throughout drag and glide. A click without movement still
selects. Dismiss hover previews when a pan starts or the pointer leaves.

Every card starts at its true date at every zoom level. Collapse colliding cards into a cluster
at the earliest member's date and reveal members on zoom only when they fit at their own dates.
**Rule 8a:** Name the cluster for its sourced era when all members fit it. When a cluster spans
eras, use a meaningful member-derived name: names that fit, a shared stem, or representative
members. Never use a bare count, the lane title, or the lane title plus a count. A count may
follow a meaningful name.

Selection must not jump the scroll position or move focus away from the chart. Show details in
the host sidebar or next to the selection, never in a duplicate panel. Provide one titled,
single-column Text view in date order, with one sentence per entry and no meaning carried only
by styling. Show dates at their actual precision (1054, not 1054-01-01). Use compact ranges
(`1814–1846`, `1935–now`, `1517–?`) on cards, in details, lists and search. Give every mark or icon
an obvious meaning or a visible label and include it in Key. Keep the calendar timeline as the
default and verify that the new chart is at least as clear as the previous version before shipping.

Trace ancestry opens the calendar without the original lane filter so cross-lane ancestors remain
visible. Clear ancestry returns to the previous branch, lane, presentation and date range. Shared
trace links show the same exit, and preserve the return branch and range when the link includes them.

> This default view is too packed. Also, the boxes don't actually align with their timelines. I want the timeline to be true and boxes should just be collapsed together that only reveal on zoom in if that is relevant. For example, American Baptist is 1907 but lines up with 1600. Also, I've still asked you to remove the "to ongoing". Replace it with "1935-now" to make it more compact.
>
> The thing for clusters is that they should be named and not have a meaningless "4 items" or soemthing like that. Make sure this is also recorded.
>
> Even "Germany - 9 bodies" isn't meaningful because it's in the germany swimlane so it's obvoius. It should actulaly be a meaningful representation of the era if possible.
>
> clulster names might need to be generated. so there might still be a data thing.

> it got split into 2 different charts instead of 1 big one, which is what I want
>
> Why are there 2 scrollbars. This seems wrong. Should only have 1 scroll bar
>
> I can't click and drag. / When I pan the stuff is not loaded in properly. / The vertical pan being broken makes it unusable
>
> I clicked into something and this is super hard to understand what is going on here
>
> I also don't understand the icons.
>
> The previous graph was easier to understand.

The site shell uses the shared `--ct-*` roles. The Graphiti
calendar adapter maps Parchment and Slate to Graphiti's light palette and Ink to
dark; this is a light/dark mapping, not a separate Graphiti palette for each site
theme. Calendar zoom transitions preserve time anchors. Make each motion configurable
on or off by the host, respect reduced motion, and never delay or hide content.

> all of these should be configurable by the integrator / host. so should be able to be enable/disabled

The Prayer Globe maps host palette roles for ocean, base land, covered land,
selected land, outlines and city markers to Graphiti's canvas tokens in
[`globe.css`](../app/prayer-globe/globe.css), with shared surface/text tokens for
labels. Coverage and selection use the same roles for every country; color is
not a per-country identity, a data scale or a substitute for the place list and
labels. The [Globe guide](prayer-globe.md#controls-and-links) describes the
renderer and host responsibilities.

## Page layout

- **One header.** Put the page name beside Main Branch in the site header, for example
  **Main Branch › Prayer globe**. Use the page name as the only `h1`. Do not add a separate
  title band or a tagline under Main Branch; remove HISTORY · IDEAS · SOURCES.
- **One consistent L2 row at most.** Below the header, use the same compact height, spacing,
  control style and order across pages: view switcher, search and filters, then actions such
  as Info and Share at the end. No title or description belongs in this row.
- **Shared component.** Build both rows with `header()` in `app/scripts/page-shell.cjs`
  (`.page-bar` for Main Branch › page name, `.page-toolbar` for the L2 row) and style them only
  from `app/shared/brand.css`: a 48 px header row, a 42 px L2 row and 32 px controls that keep
  44 px touch targets on coarse pointers. Extend segmented controls vertically only so each
  segment owns its full width without intercepting a neighbor's taps. Use `infoLink()` and
  `iconLabel()` for Info, Search, Filters and similar controls, which show only their icon on
  phones, and `long-label` / `short-label` spans when a phone needs a shorter visible name.
  Keep the full name as the accessible name. In the page bar, center icon-only artwork in its button without
  the horizontal padding used by text controls. Only Home uses `siteHeader()`.
  Keep Home's card layout controls with the intro copy, not in the site header or a separate toolbar.
- **Word Made Fire exception.** Keep "Ancient words. Fresh beats." inside the animated
  Word Made Fire header, readable over the scene and its silent static fallback. Put the
  project description in Info. Keep the Instagram and Suno playlist icons adjacent, with
  Info beside them in the header row. Put song filters inside Listen, without a separate
  header toolbar.
- **Content over chrome.** Let the chart, globe or reader fill the viewport. Keep the combined
  site header, page toolbar and any chart header chrome above it within about 15% of the desktop
  viewport height. Give the graph priority in narrow portrait and short landscape too. Use room
  for more data: expand clusters into their members when they fit, size lanes to their content
  and open zoomed to the data extent instead of wasting space.
  In Church History's individual lineage lanes, keep the name and dates in the heading;
  show relationship context on the connectors and in details rather than repeating it as a subtitle.

> Instead of havin ganother "Prayer Globe" header, add "Prayer Globe" next to Main Branch in th
> eheader. Let's merge headers.
>
> Remove the "Histories Ideas Sources" annotation
>
> Make all the L2 headers consistent also. And more compact.
>
> way too much filler. And not enough information desnity and poor use of the screen real estate.

## Controls and copy

- **No chart footer.** Keep secondary controls and content, including playback, Key/legend,
  lists, Help and notes, behind compact buttons in the chart's toolbar row.
- **No picker or chip rows.** Prefer direct manipulation: selecting a lane heading isolates
  that lane, with a visible way to clear the filter.
- **No duplicates.** Use one view switcher per surface, one control for each action and one
  consistently formatted date range label. Never give two controls on the same surface the same
  label (for example, two Text view buttons).
- **No filler.** Move instructions, captions that restate controls and methodology notes
  into Help, Info or Key. Keep a page description only when it states facts the view does not
  show. Keep required attribution, compact source links and caveats essential to reading
  the data visible near what they support; disclose secondary detail without discarding it.
- **One short freshness note.** Use a single `Last updated 10 Dec 2026`-style note per
  briefing or record, using the single latest applicable update date documented for that
  content (for prayer globe briefings, see [Freshness](prayer-globe.md#freshness)). Record detailed review history in
  the source data, not in per-section check stamps or researched/reviewed pairs.
- **Inline citations.** End the supported sentence or line with a linked marker such as `[8]`,
  including in briefings, chart details, previews and lists. No `Source:` label or separate
  citation line. The marker's accessible name identifies the source (for example
  `Source 8: Thai Bible Society`); keep full credit and provenance in the numbered source list.

> Get rid of this footer. Put it somewhere else or hide it behind a button. I hate it. It takes too much vertical space
>
> Remove this picker.
>
> Make these top level labels clickable. When clicked, it shows only that denomination. With an option to exit out of that filter.
>
> Remove all of these "Church context checked 15 Dec 2026. " ... Just keep the "Last updated" note. --> Even "Researched 10 Dec 2026 · Last reviewed 10 Dec 2026" is too verbose.
>
> For this, just put [8] at the end of the line. Don't add the word "source" or add an unnnecessary newline here. Apply this principal across all areas.

## Type and spacing

Georgia/Times for historical content and headings; system UI for controls,
metadata and graph labels. Prefer a 4px spacing rhythm, about 1.6 reading
line-height and controls about 32 px tall on desktop. On phones keep touch
targets at least 44 px through hit area, not visual bulk. Dark mode is an explicit
choice, not an automatic system preference.

[`app/shared/controls.css`](../app/shared/controls.css), loaded by every page through
`theme.css`, is the one control style for buttons, selects, text inputs, icon
buttons (`.icon-button`) and segmented toggles (`.segmented`). Its tokens keep
controls compact: `--ct-control-size` (32px), `--ct-control-padding`,
`--ct-control-gap`, `--ct-control-radius`, `--ct-control-font` and
`--ct-icon-size`. On coarse pointers buttons keep that visual size and gain an
invisible hit area `--ct-touch-target` (44px) tall. Page stylesheets size controls
with these tokens and add only layout or color; they do not restate base button rules.

Keep controls in the single toolbar row. In Church History, group date navigation
and zoom with the one date range, clear of the plot and scrollbars. At narrow
widths, compact or disclose secondary controls instead of wrapping dates below
the presentation switch. The Trace ancestry clear chip sits in the same toolbar;
3D keeps native camera zoom.

Country histories default to the calendar timeline and use **Era navigator /
Timeline / Text** and the orientation toggle in the shared L2 row. Scope, evidence limits and usage notes
are in **Info**; keep each record's own caveats and citations with that record.
An episode link keeps the same record selected across views and opens its
chapter in Era navigator. If filters exclude the linked episode, keep the
filters and show its evidence separately rather than adding it to the results.
The country plot uses Graphiti's native range, pan, zoom and **Key and lists**
in its header. Give Graphiti a viewport-sized flex frame rather than setting a
plot height: a fixed `--gt-height` opts out of its spare-track layout.
On desktop, **Shift+F2** moves between the chart and the selected record's evidence
without changing the range or moving focus on selection.

## UI review and delivery

For UI changes, compare before/after screenshots in real browsers using production-scale data
and real, visible scrollbars, and include the screenshots in the PR. Check 1440x900, 1227x870
at 1.5 scale and phone width. Measure what the reader sees: content drawn in every frame,
scroll position and vertical space used, not only long tasks. For timelines, also check both
orientations in narrow portrait and short landscape, keyboard focus visibility and order, touch
access, and that opening details preserves the view.

Fix shared chart behavior in Graphiti first, then propagate the verified revision to Main Branch
and keep requirements current in both repositories.

> the demo content in graphiti repo needs to be able to handle this and have data at this aout of scale so that it's tested properly.
>
> I want the fix to be made in graphiti and then propagated through. Keep requirements up to date.
