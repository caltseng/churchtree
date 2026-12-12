# Open data gaps

Known gaps in the denomination catalog (`history/denominations/sets/`). The catalog is not
exhaustive; the [historical coverage standard](../../docs/spec/historical-coverage-standard.md)
and [audit checklist](../../docs/spec/data-audit-checklist.md) govern additions. Each item
is research to do, not a verified record ready to import.

## Missing structure inside existing paths

- Triennial lineage: American Baptist Missionary Union (1846) and later
  mission-agency phases.
- General and Particular Baptist streams; Waterlander Mennonite context for Smyth.
- Immediate merger parents of the ALC (1960) and LCA (1962).
- Evangelical Church and United Brethren as EUB (1946) merger parents.
- Associate and northern Associate Reformed Presbyterian bodies as UPCNA (1858)
  parents.
- Old/New School Presbyterian phases, the colonial Synod of Philadelphia (1717)
  and Irish/Ulster Presbyterian context.
- Holiness phases before Pentecostal adoption for COGIC and Church of God
  (Cleveland); Church of Christ (Holiness) USA.
- ACNA's Canadian and multi-jurisdictional contributors.

## Missing streams

- Anabaptist movement and Mennonite streams; Quakers.
- Global Methodist Church (2022); EPC (1981) and ECO (2012); Cumberland
  Presbyterian and continuing ARP/Reformed Presbyterian bodies.
- Ancient, Oriental Orthodox, Church of the East and wider global coverage need a
  separately researched layer; do not add a single "undivided church" node.

## Evidence and semantics

- Low-confidence COGIC and Foursquare parentage edges remain hypotheses.
- Predecessor `end_year` before a union, aggregate nodes (German and Scandinavian
  territorial churches) and diffuse movements lack a schema-wide date convention.
- Membership figures mix scopes and observation dates.
- Some sources duplicate URLs under different IDs; some claims rest only on
  Wikipedia or on confessional self-description that should be attributed.
