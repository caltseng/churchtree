# Main Branch product specification

## Purpose

Help curious readers explore Christian history through connected institutional
histories and primary sources. Use clear explanations, traceable evidence and neutral
attribution. This is an evolving collection, not a claim to exhaustive global history.

## Current experience

Home is a tile-based picker of available tools. Church History and the Westminster
Confession reader are independent routes with shared identity and semantic theme
tokens. Adding a tool should extend the inventory without displacing existing routes.

### Church History and country timelines

Church History opens across all branches on Graphiti's proportional calendar.
Zoom from overview through decades, years and months. Overview groups are named
for their historical context; open one to see its actual members and dates, not a
new denomination. Detail views show dated cards and lifespan tracks. Vertical
detail uses tradition tracks and a shared card column. In that layout, use
**Traditions** to choose which tracks to show when more than one lane is in scope.
The months view adds in-scope events with
a [link to each event's first cited source](../architecture/data-model.md#event-citation-links).

Narrow detail views default to vertical reading. **Filters → Vertical/Horizontal**
changes the time direction without resetting the visible dates. An explicit
**Horizontal** choice survives zooming into phone detail; scroll inside the plot
to follow time. Church History and the China, Cambodia and Thailand calendars keep
lane headings and event labels upright in both orientations.
Level transitions keep dates and focus anchored; reduced motion uses a short
crossfade. See the [theme mapping](../design-language.md#graph-rendering).

When a selected body has structural relationships in scope, its story lists
dated connections to ancestors, descendants and contributors. Open a
relationship for its original evidence and endpoints without losing the
calendar window. **Explore relationships** and **Graphiti 3D**
are opt-in. **Trace ancestry** drills the same proportional calendar down to a
body's ancestors; a toolbar chip returns to the previous view and
`?ancestry=<id>` restores the drill-down. Renderer failures show a retry instead of switching automatically. If 3D is
unavailable, readers can explicitly choose **Use Graphiti 2D**. See the
[renderer contract](../architecture/README.md#graphiti-rendering).

Users can search across branches, select nodes/edges, trace ancestors and navigate
to supported successors. Profiles explain why a body formed and how it continued or
ended; they include milestones before key people, beliefs, documents and sources.
Lifespan labels distinguish present-day bodies, recorded endings and uncertainty.
Origins can stay visible outside the time scale. Desktop uses a resizable split;
mobile uses touch controls and a reading sheet, with no page-width overflow.

### Prayer Globe

Search covered countries and their largest cities or pick them on the globe.
**World overview** shows shared context and developments; **Christian prayer** adds
church context and prayer focuses. Place and mode are shareable by URL, for
example [Lagos in World overview](https://main-branch.com/prayer-globe/?mode=overview#lagos).
Numbered citations jump to named source entries. Search and briefings stay
available if the map renderer fails after data loads. See the
[Prayer Globe guide](../prayer-globe.md) for controls and recovery.

### Westminster

The Westminster reader prioritizes its complete, identified historical text, stable
chapter/section links and accessible navigation. Editorial study material must be
optional, attributed and distinct from the primary text. Edition differences and
modern subscription policies must not be conflated. The deeper chapter layer is
being researched in its separate plan; its completion requires content and UI review.

## Content/model

Use the normalized node/edge/event/source/citation model in
[architecture/data-model.md](../architecture/data-model.md), not parent_id/split_reason
fields embedded in an oversimplified tree. Mergers and multiple influences require a
graph. Notes and canonical set JSON precede bundling. Expected historical coverage
and missing-node assessment are defined in [historical coverage](historical-coverage-standard.md).

The current scope emphasizes US Protestant traditions and European roots. Existing
Pentecostal records do not establish complete Pentecostal coverage. Missing merger
parents, intermediate organizations and major traditions must be prioritized and
researched rather than hidden behind apparently direct edges. Broader early/global
history is a separately bounded expansion, not an invented universal root date.

## Quality and delivery

The built artifact is checked and browser-tested before publication. Main requires
PRs and passing CI; trusted PRs can auto-merge while that policy is enabled. Historical
accuracy, licensing and source strength require editorial review beyond automation.
Use [user scenarios](../user-scenarios.md) for observable acceptance and
[deployment](../deployment.md) for current infrastructure.

## Planned, not yet a completed product

- Topic-centered histories of beliefs/disagreements, such as communion, with
  positions, documents and milestones across traditions.
- Expansion of canonical nodes according to the audited gap priorities.
- A complete scholarly chapter-study layer for the confession; initial research or
  a generated scaffold must not be counted as completed coverage.

The earlier Phase 0/Mermaid and single-Presbyterian prototype phasing is historical.
GitHub Pages serves the site and static Westminster readers. The versioned Go
content API on Cloud Run serves Church History search and extended details and
Prayer Globe data; it does not serve the site documents. There are no user
accounts. See [deployment](../deployment.md#architecture) for the current topology.
