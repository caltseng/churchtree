# Data model

Church history is stored as a directed graph and rendered as a timeline or tree.
Each folder in `data/sets/` holds bare JSON arrays: `nodes.json`, `edges.json`,
`events.json` and optional `sources.json`/`citations.json`. Shared tags, sources
and citations live in `data/common/`. See
[presbyterian-us/nodes.json](../../data/sets/presbyterian-us/nodes.json) for a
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
- `zoom_tier` is present in the data but unused by any renderer.

## Authority

[scripts/validate-data.cjs](../../scripts/validate-data.cjs) enforces unique IDs,
names, start years, edge endpoints, successors and citation references. The
explorer source defines which fields are displayed. Editorial standards are in
[Historical coverage](../spec/historical-coverage-standard.md); a populated
record is not proof of complete history.
