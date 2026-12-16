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
historical records. It follows the [Graphiti timeline design contract](https://github.com/caltseng/graphiti/blob/38acf6fac32c69d0837dfb1aa0ac2b8621262052/docs/design/timeline-zoom-design.md#presentation-data-the-data-gaps).
The site build publishes it with the compact graph. Original records and
citations still come from the matching content service when opened.

Three layers are distinct. The structured editorial records (`events.json`,
`sources.json`, `citations.json`) stay structured: each event lists citation
IDs, each citation names a `source_id`, and each source has separate `title`
and `url` fields. The build derives presentation rows from them; for events
it [flattens every cited source](../../app/scripts/build-site.cjs#L64-L97) into
one `source` string, `Title (URL); Title (URL)`, and publishes
`{ id, label, year, source, nodeIds }`. The explorer then
[maps each row](../../app/church-history/explorer.js#L627) to Graphiti's
[`TimelineEvent`](https://github.com/caltseng/graphiti/blob/38acf6fac32c69d0837dfb1aa0ac2b8621262052/src/timeline-presentation.ts#L36)
`{ id, label, placement, source }` at the pinned revision. The table names
that Graphiti contract; it is not a field list for the editorial records.

| Contract | Church History data and provenance |
| --- | --- |
| Body `label`, `shortLabel`, `role` | Use the node's `name` for the full label and `bodies[node.id].shortLabel` over the existing `short_label` (or `name` if neither is supplied). Optional `role` describes selected parallel bodies using their cited profiles. Roles are display annotations, not a judgment about legitimacy or ancestry. Keep `USA` as a familiar geographic designation; do not use insider initials such as `MEC` or `MECS`. |
| Relationship `phrase` and date | Join `relationships[edge.id].phrase` with the original endpoints and `edge.year`. Read the full label as “source *phrase* target”; the copy paraphrases the edge's cited name and description. The overlay marks approximate years and the documented end of gradual separation. `null` means undated; a `target-start` year remains in Evidence, not as the date of the relationship. Low-confidence routes are references, not institutional lineage. |
| Curated group `{ title, members }` | Map each existing [curated cluster](../../app/church-history/graph-groups.js)'s `name` to `title` and reuse its member IDs exactly. These editorial groupings do not imply shared ancestry or create new bodies. |
| Headline relationship `{ name }` | Optional `relationships[edge.id].name` selects an overview landmark from the cited relationship. When several edges represent one union, only one is named at overview; the detailed view should still show every original participant. |
| Context period `{ label, start, end }` | The period's `sourceNodeId` identifies the cited node whose start and end years bound it. These are editorial selections of recorded spans, not dates for broader movements; omit spans with an unknown endpoint. |
| Event `{ id, label, placement, source }` | The build publishes every curated [`events.json`](../../history/denominations/sets/methodist-us/events.json) record with its original year. `eventLabels[event.id]` replaces an insider-initial name with everyday names; otherwise the record's `name` is used. `source` is the flattened text described above, not structured links. Related edges' endpoints and `related_node_ids` scope an event to a filtered view; events without either appear only when no tradition or ancestry filter is active. |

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

Run `npm run build` then `node --test app/scripts/test-history-presentation.cjs`
to validate the overlay against the same source records used by the site.

### Known gap: event citations are not links

The pinned Graphiti runtime prints an event's `source` as plain text in its
details (`Source: …`) and tooltip. Event citations are visible as text, but their URLs cannot be focused or activated. The deployed site
was observed using this runtime and flattened data on 2026-12-16. See the
[independent post-merge finding](https://github.com/caltseng/churchtree/pull/267#issuecomment-7755404936).
Graphiti
[#65](https://github.com/caltseng/graphiti/pull/65) (merged as
[`a28b4b5`](https://github.com/caltseng/graphiti/blob/a28b4b59bf99e8477868a7236254a64d78cad8b8/src/timeline-presentation.ts#L43))
adds an optional structured `sourceLink { label, href }`. ChurchTree has not
yet adopted it: the pin, build and explorer still use plain text. Phalanx item
ChurchTree `c9b48d2fe373431aa0db2125e8ee4761` tracks that adoption. When it
ships, update this section with the new contract and its verified evidence.
This note is not an accessibility certification. The finding also records that
#267's pre-merge independent approval covered an earlier candidate, not the
merged one. Its successful CI and deployment are technical facts; they do not
make that merge retroactively compliant or approved.
