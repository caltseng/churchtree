# Data model

Church history is stored as a directed graph and rendered as a timeline or tree.
Each folder in `history/denominations/sets/` holds bare JSON arrays:
`nodes.json`, `edges.json`, `events.json` and optional
`sources.json`/`citations.json`. Shared tags, sources and citations live in
`history/denominations/common/`. See
[presbyterian-us/nodes.json](../../history/denominations/sets/presbyterian-us/nodes.json) for a
real record.

## Semantics

- A node is a `denomination` or a `movement`. A node can have many parents
  (mergers, shared origins) and many children (splits).
- An edge runs `from_id` (parent) to `to_id` (child) with type `split`, `merge`,
  `origin`, `continuation` or `influence`. Influence transmits ideas or practice;
  it is not institutional parentage and may predate the target's constitution.
  Do not force fellowship or cooperation into a split.
- Events link to the edges and nodes they explain. Citations point at a source
  with a precise locator.
- Every node needs a finite integer `start_year`. Never invent a year: resolve an
  uncertain origin before import and explain the date basis in prose. Other years
  (`end_year`, edge and event years) may be `null` when unknown.
- `current_status: "active"` gives an individual record a bold border and an
  "active today" label in the Church History explorer. Missing or `unknown`
  status, or a missing `end_year`, asserts nothing about survival.

## Authority

[app/scripts/validate-data.cjs](../../app/scripts/validate-data.cjs) enforces unique IDs,
names, start years, edge endpoints, successors and citation references. The
explorer source defines which fields are displayed. Editorial standards are in
[Historical coverage](../spec/historical-coverage-standard.md); a populated
record is not proof of complete history.

## Timeline presentation data

The [presentation layer](../../history/denominations/presentation.json) supplies
editorial display copy to the Church History calendar without changing
historical records. It follows the [Graphiti timeline design contract](https://github.com/caltseng/graphiti/blob/e64839ef0afaf7fc43fda28349892bf72bff9297/docs/architecture/timeline-levels.md).
The site build publishes it with the compact graph. Original records and
citations still come from the matching content service when opened.

Three layers are distinct. The structured editorial records (`events.json`,
`sources.json`, `citations.json`) stay structured: each event lists citation
IDs, each citation names a `source_id`, and each source has separate `title`
and `url` fields. The build derives presentation rows from them; for events
it [keeps every cited source](../../app/scripts/build-site.cjs#L64-L101) both as
one `source` string, `Title (URL); Title (URL)`, and as `sources` records
`{ title, url }`, publishing `{ id, label, year, source, sources, nodeIds }`.
The [Church History timeline controller](../../app/church-history/explorer-timeline.js) maps each row to Graphiti's
[`TimelineEvent`](https://github.com/caltseng/graphiti/blob/e64839ef0afaf7fc43fda28349892bf72bff9297/src/timeline-presentation.ts#L36)
`{ id, label, placement, source, sourceLink }` at the pinned revision. The table names
that Graphiti contract; it is not a field list for the editorial records. Church History and
Country History use the [shared Graphiti adapter](../../app/shared/graphiti-timeline.mjs) to map dates to placements.

| Contract | Church History data and provenance |
| --- | --- |
| Body `label`, `shortLabel`, `role` | Use the node's `name` for the full label and `bodies[node.id].shortLabel` over the existing `short_label` (or `name` if neither is supplied). Optional `role` describes selected parallel bodies using their cited profiles. Roles are display annotations, not a judgment about legitimacy or ancestry. Keep `USA` as a familiar geographic designation; do not use insider initials such as `MEC` or `MECS`. |
| Relationship `phrase` and date | Join `relationships[edge.id].phrase` with the original endpoints and `edge.year`. Read the full label as “source *phrase* target”; the copy paraphrases the edge's cited name and description. The overlay marks approximate years and the documented end of gradual separation. `null` means undated; a `target-start` year remains in Evidence, not as the date of the relationship. Low-confidence routes are references, not institutional lineage. |
| Curated group `{ title, members }` | Map each existing [curated cluster](../../app/church-history/graph-groups.js)'s `name` to `title` and reuse its member IDs exactly. These editorial groupings do not imply shared ancestry or create new bodies. |
| Headline relationship `{ name }` | Optional `relationships[edge.id].name` selects an overview landmark from the cited relationship. When several edges represent one union, only one is named at overview; the detailed view should still show every original participant. |
| Context period `{ label, start, end }` | The period's `sourceNodeId` identifies the cited node whose start and end years bound it. These are editorial selections of recorded spans, not dates for broader movements; omit spans with an unknown endpoint. |
| Event `{ id, label, placement, source, sourceLink }` | The build publishes every curated [`events.json`](../../history/denominations/sets/methodist-us/events.json) record with its original year. `eventLabels[event.id]` replaces an insider-initial name with everyday names; otherwise the record's `name` is used. `source` credits each cited source's title and URL, and `sources` keeps them as `{ title, url }` records. The explorer passes the first cited source as Graphiti's `sourceLink`, a native link in event details; Graphiti shows one link per event, so further sources stay in the published data only. Related edges' endpoints and `related_node_ids` scope an event to a filtered view; events without either appear only when no tradition or ancestry filter is active. |

Do not interpret the year suffix of an edge ID as a date. Separatist dissent,
Scandinavian Lutheran influence, and the later Pentecostal influence on the
Church of God (Cleveland) are gradual or undated in the sources. The
reported National Baptist parentage of the Church of God in Christ is
unverified and undated. The Foursquare record's 1923 is its documented
Angelus Temple beginning, not verification of the reported split. Neither
low-confidence relationship is an overview landmark. If a consumer needs to
position an undated edge, it must distinguish a visual fallback from a
historical date.

The emergence of the Holiness movement within Methodism (1850) and the
Holiness movement's influence on Pentecostalism (1900) use approximate era
markers, not exact event years. The Disciples' relationship to the Independent
Christian Churches uses 1926 as the start of the documented gradual separation
(1926–1971), not its completion or a single split event. Show these qualifiers
alongside the date rather than displaying a bare year as an exact event date.

Run `npm run build` then `node --test app/church-history/test-history-presentation.cjs`
to validate the overlay against the same source records used by the site.

### Event citation links

Before this change, the pinned Graphiti runtime printed an event's `source` as
plain text in its details (`Source: …`), so citation URLs could not be focused
or activated; see the
[independent post-merge finding](https://github.com/caltseng/churchtree/pull/267#issuecomment-7755404936).
ChurchTree's pinned Graphiti runtime includes
[#65](https://github.com/caltseng/graphiti/pull/65). The explorer passes each
event's first cited source as `sourceLink { label, href }`: a native link named by the
source title, opened by normal browser navigation. `test-history-presentation.cjs`
checks that all curated events publish structured sources with an HTTP(S) first
source. `test-graphiti.cjs` checks a filtered event's link destination, keyboard
reach and activation, and that closing details restores focus to the event.

Remaining gap: Graphiti accepts one link per event. Events citing several
sources link only the first in their details; the others remain in the
published `source` and `sources` data. Showing every source needs a Graphiti
change.

This note is not an accessibility certification. The finding also records that
#267's pre-merge independent approval covered an earlier candidate, not the
merged one. Its successful CI and deployment are technical facts; they do not
make that merge retroactively compliant or approved.
