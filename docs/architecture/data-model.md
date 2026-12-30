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
names, start years, edge endpoints, successors and citation references. It uses
the same traversal as release packaging for ordinary citations, context citations
and profile citation maps. The explorer source defines which fields are displayed.
Editorial standards are in [Historical coverage](../spec/historical-coverage-standard.md); a populated
record is not proof of complete history.

## Timeline presentation data

The [presentation layer](../../history/denominations/presentation.json) supplies
editorial display copy to the Church History calendar without changing
historical records. It follows the [Graphiti timeline design contract](https://github.com/caltseng/graphiti/blob/4013462710cdcd1c87b763566dd7ed5719a13031/docs/architecture/timeline-levels.md).
The site build publishes it with the compact graph. Original records and
citations still come from the matching content service when opened.

Three layers are distinct. The structured editorial records (`events.json`,
`sources.json`, `citations.json`) stay structured: each event lists citation
IDs, each citation names a `source_id`, and each source has separate `title`
and `url` fields. The build derives presentation rows from them; for events
it [keeps every cited source](../../app/scripts/build-site.cjs) as
`sources` records `{ id, title, url, publisher, published, kind }` and each
claim-level reference as `citations` `{ id, source_id, locator, accessed, note }`,
publishing `{ id, label, year, sources, citations, nodeIds }`.
The [Church History timeline controller](../../app/church-history/explorer-timeline.js) maps each row to Graphiti's
[`TimelineEvent`](https://github.com/caltseng/graphiti/blob/4013462710cdcd1c87b763566dd7ed5719a13031/src/timeline-presentation.ts)
`{ id, label, placement, citations, lane }` at the pinned revision. The table names
that Graphiti contract; it is not a field list for the editorial records. Church History and
Country History use the [shared Graphiti adapter](../../app/shared/graphiti-timeline.mjs) to map dates to placements.
The default named-lineage calendar uses the same era ranges and relationship
phrases for bands and notes; cited event marks are in Classic calendar.

| Contract | Church History data and provenance |
| --- | --- |
| Body `label`, `shortLabel`, `role`, `milestone` | Use the node's `name` for the full label and `bodies[node.id].shortLabel` over the existing `short_label` (or `name` if neither is supplied). Optional `role` describes selected parallel bodies using their cited profiles. Roles are display annotations, not a judgment about legitimacy or ancestry. Keep `USA` as a familiar geographic designation; do not use insider initials such as `MEC` or `MECS`. Optional `milestone: true` passes the record to Graphiti's `presentationData.milestones`: it keeps its own card at its recorded start instead of joining an earlier collision cluster, on a separate cross-axis track; earlier members stay clustered at their earliest date. Use it sparingly for records the owner needs visible at overview. |
| Relationship `phrase` and date | Join `relationships[edge.id].phrase` with the original endpoints and `edge.year`. The Explore relationships card shows the phrase instead of a generic type; its accessible name and named-lineage connector tooltip read “source *phrase* target.” The copy paraphrases the edge's cited name and description. The overlay marks approximate years and the documented end of gradual separation. `null` means undated; a `target-start` year remains in Evidence, not as the date of the relationship. Low-confidence routes are references, not institutional lineage. |
| Cluster `groupTitle` and curated group `{ title, members }` | `eras` partitions each visible tradition by the recorded **start years** of its entries. Inclusive bounds cover from the first to the last plotted start; they are display bins, not claims about when a movement began or ended. Each era lists its exact members and citations for its framing. Use the title only when every cluster member belongs to that era; otherwise let Graphiti name it from its members. The pinned renderer's existing [editorial stack member IDs](../../app/church-history/graph-groups.js) are unchanged; these are neither ancestry nor additional bodies. Opening an era-titled cluster shows numbered framing citations with full evidence. |
| Headline relationship `{ name }` | Optional `relationships[edge.id].name` selects an overview landmark from the cited relationship. When several edges represent one union, only one is named at overview; the detailed view should still show every original participant. |
| Context period `{ label, start, end }` | The period's `sourceNodeId` identifies the cited node whose start and end years bound it. These are editorial selections of recorded spans, not dates for broader movements; omit spans with an unknown endpoint. |
| Event `{ id, label, placement, citations, lane }` | The build publishes every curated [`events.json`](../../history/denominations/sets/methodist-us/events.json) record with its original year. `eventLabels[event.id]` replaces an insider-initial name with everyday names; otherwise the record's `name` is used. `sources` keeps every cited source with its publisher, title, date and URL. Each becomes one `citations` entry `{ name, marker, href }`, so Graphiti ends the event's date line with `[1][2]` markers named by the source; a marker opens the numbered evidence entry. Related edges' endpoints and `related_node_ids` scope an event to a filtered view; events without either appear only when no tradition or ancestry filter is active. `lane` is the tradition shared by every linked record, or `church-history:cross-tradition` when they span traditions or none, so lane focus hides it. |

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
After `npm run build:server`, run `node app/church-history/test-cluster-labels.cjs`
to list and validate rendered cluster labels at desktop and phone widths.

### Event citation links

Before this change, the pinned Graphiti runtime printed an event's `source` as
plain text in its details (`Source: …`), so citation URLs could not be focused
or activated; see the
[independent post-merge finding](https://github.com/caltseng/churchtree/pull/267#issuecomment-7755404936).
With [Graphiti #111](https://github.com/caltseng/graphiti/pull/111), the explorer
passes every cited source as an inline `[n]` marker at the end of the event's date
line, with no `Source:` label. Each marker is named `Source n: Publisher` and opens
a dialog focused on the numbered entry with the publisher, title, date, locator and
link. `test-history-presentation.cjs` checks that all curated events publish their
sources in order. `test-graphiti.cjs` checks marker order, accessible names, visible
focus, keyboard activation, complete evidence, and that closing details restores
focus to the event.

This note is not an accessibility certification. The finding also records that
#267's pre-merge independent approval covered an earlier candidate, not the
merged one. Its successful CI and deployment are technical facts; they do not
make that merge retroactively compliant or approved.
