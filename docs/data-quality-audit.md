# ChurchTree data-quality audit

Audit date: 2026-11-13 (America/Los_Angeles). Scope: the working-tree JSON in all 13 `data/sets/*` directories and `data/common`, with supporting architecture, collection, audit, and notes documentation. This is an audit of an actively changing working tree, not a committed release. The initial audit was read-only. The user subsequently authorized dataset-wide enrichment and verified historical corrections; the follow-up section below records those changes and supersedes the baseline counts and unresolved-reference findings. Unrelated existing modifications were preserved.

## Assessment

The graph is structurally usable but is not yet a consistently sourced historical reference. Its most serious risks are misleading institutional lineage, dates that combine different kinds of milestones, and apparent citation coverage that does not establish support for individual claims. Repairing source bundling is necessary, but will not resolve these content issues.

Priority meanings: **P1** affects historical interpretation or traceability and should precede publication as a reliable reference; **P2** affects completeness, comparability, or maintainability. “Confirmed” below means a reproducible local defect or a specific discrepancy supported by the linked external evidence. “Review” means the representation needs investigation or an explicit modeling decision; it is not permission to replace a historical claim automatically.

## Method and limits

All available JSON arrays were parsed and combined in memory, including shared and set-local citations/sources. Checks covered required keys, integer years, duplicate IDs within entity collections, edge endpoints, event links, citation references including nested key dates, citation-to-source references, directed cycles, isolated nodes, basic temporal consistency, source composition, and direct citation attachment. The audit also read the complete edge descriptions and node dates/statuses and sampled explanatory notes and detailed Presbyterian records.

The snapshot contained 63 nodes, 70 edges, 37 events, 71 sources, 180 citations, and an empty tag array. These counts describe raw source JSON, not `data/data.js`. A temporary inventory used for the checks is under `.tmp/data-audit/`; it is diagnostic material, not a canonical dataset or required deliverable.

External verification was a purposive sample of high-impact dates, parentage, naming, demographic scope, and disputed causation. It was not a random sample, a full fact-check of 170 graph records, or a complete HTTP/link audit of 71 source URLs. Official histories provide strong evidence of institutional dates and self-description, but their theological or causal assessments require attribution and corroboration. A successful page fetch does not establish that every claim attached to it is true. Failed retrieval by the research tool does not establish a dead URL.

The parent chat is fixing the previously identified omission of `data/common` sources and citations from the generated bundle. This report does not count that known implementation problem as a new historical-data defect, and does not assess the final explorer or validator being developed concurrently. Re-run counts and resolution checks after those changes settle.

## Dataset inventory and coverage

“Uncited nodes” means no node-level `citations` array with an entry. Edge citations are not counted as support for node distinctives or membership.

| Dataset under `data/sets/` | Nodes | Edges | Events | Uncited nodes | Principal audit concern |
|---|---:|---:|---:|---:|---|
| adventist-us | 4 | 4 | 4 | 4 | Missing citation ID on awakening origin; distinguish Sabbatarian roots from later organization |
| anglican-europe | 2 | 2 | 1 | 2 | 1534 is a Reformation milestone; founding/continuity convention needs explanation |
| anglican-us | 2 | 1 | 1 | 2 | TEC/ACNA lineage omits Canadian contributors; 1785 needs milestone precision |
| baptist-europe | 3 | 3 | 1 | 3 | Separatist edge dated 72 years before child; Orthodox node misplaced and isolated |
| baptist-us | 8 | 7 | 7 | 8 | Triennial-to-ABCUSA chronology and naming are misleading |
| holiness-restorationist-us | 7 | 6 | 4 | 7 | Two missing citation IDs; census recognition represented as an instantaneous split |
| lutheran-europe | 3 | 4 | 1 | 3 | Regional aggregates presented with single dates; influence mixed with institutional origins |
| lutheran-us | 6 | 4 | 2 | 6 | ELCA effective date; WELS isolated; predecessor histories incomplete |
| methodist-europe | 1 | 2 | 1 | 1 | 1738 milestone and “dissolved” movement status need qualification |
| methodist-us | 6 | 7 | 4 | 6 | 1828 versus 1830 distinction; major Black Methodist and recent branches absent |
| pentecostal-us | 5 | 6 | 4 | 5 | Founding versus Pentecostal adoption; unclear AG scope; Foursquare split claim |
| presbyterian-europe | 9 | 17 | 2 | 9 | Missing citation ID; influence dates precede targets; aggregate membership assigned locally |
| presbyterian-us | 7 | 7 | 5 | 0 | Better direct provenance, but attribution, claim coverage, and fragile locators remain |

All 70 edges and 37 events have at least one citation ID, but six edges include an unresolved ID. All 63 nodes have distinctives and a size-estimate field (often `unknown`), while 56/63 nodes (88.9%) have no direct citations. Only 16 nodes have `summary`; only the seven US Presbyterian nodes have `key_figures` and `key_dates`. This is uneven enrichment, not a required-field failure.

## P1 — Reproducible integrity and provenance defects

### 1. Six citation references do not resolve — confirmed

None of the following IDs exists in the combined common and set-local citation arrays. Restoring common-source bundling alone cannot fix them.

| File | Record ID | Missing citation ID |
|---|---|---|
| `data/sets/adventist-us/edges.json` | `second-great-awakening-to-millerism-1831` | `cite-millerism-second-great-awakening` |
| `data/sets/baptist-europe/edges.json` | `church-of-england-to-english-separatists-1534` | `cite-church-of-england-separatists` |
| `data/sets/holiness-restorationist-us/edges.json` | `methodist-movement-to-holiness-movement-1850` | `cite-holiness-movement-methodism` |
| same | `holiness-movement-to-nazarene-1908` | `cite-nazarene-holiness-origins` |
| `data/sets/pentecostal-us/edges.json` | `holiness-movement-to-pentecostalism-1900` | `cite-pentecostalism-holiness-roots` |
| `data/sets/presbyterian-europe/edges.json` | `english-reformation-to-english-congregation-geneva-1555` | `cite-english-congregation-geneva-exiles` |

Remedy: research each actual relationship and add a precise source/citation, or remove the unsupported reference and mark the claim unresolved for review. Do not create placeholder citations that merely make a validator green.

### 2. Citation quantity substantially overstates support — confirmed

`data/common/sources.json` contains 65 Wikipedia sources; the six additional sources in `data/sets/presbyterian-us/sources.json` are denominational/history sites. Thus 65/71 sources (91.5%) and 162/180 citation records (90%) point to Wikipedia. Wikipedia can locate research leads, but these records are not independent corroboration of one another.

Eighty-six citation records are not referenced by nodes, edges, events, or their key dates in the JSON snapshot. Some may still serve Markdown notes; they should not be deleted without checking those consumers. Examples include `cite-sda-members`, `cite-elca-members`, `cite-catholic-church-members-2025`, and `cite-church-of-england-members-2024`: their existence in the registry does not attach evidence to the displayed size estimates.

Even the seven directly cited Presbyterian nodes do not map each distinctive to evidence. `pcusa.distinctives` includes `Barthianist`, while its attached citations describe formation, reunion, and moderators. A reunion source does not by itself establish a denomination-wide theological classification. Likewise, the PCA edge has citations for founding and participants, but its reasons include claims about Scripture and Christology that need separate support and attribution.

Remedy: build a claim inventory for dates, parentage, causes, distinctives, figures, and statistics. Attach claim-specific evidence or introduce field/claim references; retain explicit unsupported status until reviewed. Use official statistical reports and archival records for factual claims, and independent scholarship for contested causal interpretations.

### 3. Locator strings are not consistently reproducible — confirmed limitation

All 180 citations contain a locator and access date; all 180 resolve to a source. However, `data/sets/presbyterian-us/citations.json` uses locators such as `L502`, `L509`, and `L460-L462`. These are extraction-line references, not stable sections or anchors on the source pages. On this audit's fetch, the PCUSA historical page has only 86 extracted lines, and its first-General-Assembly passage appears at line 50. No archived extraction is recorded in the citation. Common citations such as `Infobox: members` are understandable but vulnerable to page edits and do not preserve the cited revision.

Remedy: record section titles/anchors, publication metadata, a short identifying passage or claim paraphrase, and stable revision/archive links when possible. Preserve access dates separately from observation years. Two existing source URLs (PCA December 4 history and PCUSA Heritage Sunday) could not be retrieved with the research tool; mark them for a later browser/link check rather than declaring them broken.

## P1 — Historical accuracy and relationship semantics

### 4. ELCA formation is recorded as 1987 without the effective 1988 distinction — verified discrepancy

In `data/sets/lutheran-us/nodes.json`, ELCA starts in 1987 and ALC/LCA/AELC end in 1987. The three `*-to-elca-1987` merger edges and the corresponding event in `events.json` describe merger/formation in 1987. The [ELCA's official history](https://www.elca.org/about-the-elca/who-we-are/history) says the church formed in 1988 and distinguishes the April 1987 constituting convention. Its [1987 transition record](https://elcamediaresources.blob.core.windows.net/cdn/wp-content/uploads/CWA1987.pdf) schedules startup for January 1, 1988.

Proposed review: retain a 1987 constituting-convention milestone and use 1988 for effective merger/startup. Review predecessor end-year conventions together: an end year of 1987 can mean the final active calendar year, while an effective merger date is 1988. Do not mechanically replace every 1987 occurrence. Also review `scandinavian-churches-to-elca-1987` in `lutheran-europe/edges.json`, which describes heritage rather than a direct organizational origin.

### 5. Triennial-to-ABCUSA continuation collapses separate organizations and later names — verified discrepancy

`data/sets/baptist-us/edges.json`, record `triennial-to-abcusa-1907`, and `events.json`, record `event-abcusa-1907`, say the Triennial Convention reorganized as American Baptist Churches USA in 1907. `nodes.json` ends the Triennial body in 1907 with status `merged`. The [ABCUSA official history](https://www.abc-usa.org/our-history) instead describes the 1814 convention as a predecessor of the foreign-missions board, northern societies coordinating through the Northern Baptist Convention in 1907, and the ABCUSA name being adopted in 1972 (after the 1950 American Baptist Convention name).

Proposed review: separate the missionary-society lineage from the 1907 umbrella convention and add the 1950/1972 naming milestones. A modern label for a continuous body can be acceptable, but the current event and edge assert a specific reorganization directly into that label. Revise the Triennial end date/status only after archival confirmation.

### 6. Pentecostal origins precede their modeled parent — confirmed internal contradictions; institutional history verified

In `data/sets/pentecostal-us/edges.json`, `pentecostalism-to-cog-cleveland-1886` and `pentecostalism-to-cogic-1897` are `origin` edges from a movement whose node starts in 1906. Their prose now acknowledges earlier Holiness roots, but the typed graph still depicts formation from a future parent. `holiness-movement-to-pentecostalism-1900` also predates its target's 1906 start. `nbcusa-to-cogic-1896` predates its target's 1897 start.

The [Church of God's official history](https://churchofgod.org/about/a-brief-history-of-the-church-of-god/) documents an 1886 Christian Union beginning and later developments. [COGIC's official history](https://www.cogic.org/about-us/our-history/) distinguishes its 1897 name from Mason's 1907 Azusa experience; its [founder account](https://www.cogic.org/about-us/our-founder/) also describes the 1907 division over Pentecostal teaching. These sources support distinguishing organizational foundation, Holiness ancestry, and later Pentecostal identity. They do not, by themselves, establish the exact national-convention parent/date asserted by the 1896 edge.

Proposed review: model pre-Pentecostal foundations separately from adoption/influence milestones. Keep the 1896 national-convention split claim pending stronger evidence. Do not simply move well-supported 1886/1897 founding dates to 1906.

### 7. Other temporal warnings need relationship-specific rules — confirmed local warnings

| File | Edge ID | Warning |
|---|---|---|
| `data/sets/baptist-europe/edges.json` | `church-of-england-to-english-separatists-1534` | Child begins 1606; edge claims a split in 1534 |
| `data/sets/presbyterian-europe/edges.json` | `genevan-reformed-to-church-of-scotland-1559` | Influence precedes target's 1560 start |
| same | `english-congregation-geneva-to-presbyterian-polity-scotland-1555` | Influence precedes target's 1581 start |
| same | `genevan-reformed-to-presbyterian-polity-scotland-1541` | Influence precedes target's 1581 start |

Together with finding 6, these are eight temporal warnings. A formative influence can legitimately predate a target's constitution, so the three Presbyterian influence edges are not proven historical errors. The Separatist split is a stronger date/identity inconsistency: determine whether the node means the broad Separatist movement or a particular 1606 congregation. The node's generic “Believer's baptism” distinctive also risks projecting later Baptist identity onto Separatists generally; this remains a research question.

The model in `docs/architecture/data-model.md` lists only split/merge/origin/continuation, while three records use `influence`. Approve and document that type and its chronology explicitly. Add event-kind/date-precision conventions instead of making one integer represent founding, legal incorporation, census recognition, and cultural influence interchangeably.

### 8. Restoration splits are too instantaneous — verified qualification

`data/sets/holiness-restorationist-us/edges.json`, `disciples-to-coc-1906`, says Churches of Christ separated in 1906. The [Disciples' official history](https://disciples.org/our-identity/history-of-the-disciples/) describes gradual separation later recognized separately by the 1906 federal census. The same history supports the 1832 Stone-Campbell union and a separation beginning in 1926 with major withdrawals during 1967–69. Thus `disciples-to-independent-1926` has a defensible starting milestone, but its asserted 1926–1971 range was not fully verified in this sample.

Proposed review: label 1906 as census recognition; distinguish the 1832 movement union from later denominational restructuring, and represent the independent-church separation as a process. Preserve uncertainty about the exact endpoint until researched.

## P2 — Additional accuracy and neutrality review

### 9. Founding and naming conventions need qualifications, not automatic date replacement

* **Foursquare:** `data/sets/pentecostal-us/nodes.json` and `edges.json` give a 1923 founding and direct split from Assemblies of God. The [official timeline](https://www.foursquare.org/about/history/) supports Angelus Temple opening in 1923 and incorporation steps in 1927. It does not establish the direct denominational-split claim. Keep 1923 as a supported ministry milestone; independently research the parentage before deciding whether `split` is warranted.
* **Methodist Protestant:** `data/sets/methodist-us/{nodes,edges,events}.json` uses 1828. Official UMC material itself uses different milestones: [At-a-Glance](https://www.umc.org/en/content/united-methodists-at-a-glance) says a split in 1828, while its [historical series](https://www.umc.org/content/splits-separations-reconciliations-gcah-video-series) says denomination formation in 1830. [Emory's historical exhibition](https://dia.pitts.emory.edu/exhibits/exhibitcatalogs/Pitts_WesleyanaExhibitionCatalog_Spring2018.pdf) distinguishes the 1828 Associated Methodist Churches from the 1830 name. Treat this as milestone ambiguity, not a verified two-year error.
* **Catholic/Orthodox:** `catholic-church` in `presbyterian-europe/nodes.json` and `eastern-orthodox-tradition` in `baptist-europe/nodes.json` both start at 1054. That is a conventional schism marker, not a neutral institutional founding date. The [Orthodox Church in America's account](https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/eleventh-century/the-great-schism) describes a separation that deepened over time. Add a milestone/date-basis explanation rather than choosing a new founding year on behalf of either tradition.
* **Anglican:** `anglican-us` uses 1785 as TEC formation. The official [Episcopal timeline](https://www.episcopalchurch.org/who-we-are/our-history/timeline-of-the-episcopal-church/) could not be fetched (403), so this audit does not settle 1785 versus later constitutional milestones. ACNA's description names Canadian participants but provides only a TEC parent edge; document the abstraction or add sourced contributors. The 1534 Church of England start similarly needs an explicit Reformation-milestone convention.
* **Adventist control check:** the 1863 SDA organization year in `adventist-us` agrees with the [official Adventist Yearbook](https://www.adventistyearbook.org/entity?EntityID=10010&highlight=oh) and [anniversary account](https://adventist.news/news/singing-prayer-mark-churchs-150th-anniversary-in-headquarters-ceremony). This verifies that date, not all Millerite parentage or membership claims.

### 10. Membership fields mix entity scope, observation dates, and definitions

Confirmed local problems:

* `data/sets/presbyterian-europe/nodes.json`, `swiss-reformed-zurich`, carries 1,782,513 members for the **Protestant Church in Switzerland**, not a Zurich-specific body. The parenthetical admits the different population, but assigning it to this node still makes a comparison misleading. `presbyterian-migrations-america` uses migrant totals as a size estimate rather than church membership.
* `data/sets/pentecostal-us/nodes.json`, `assemblies-of-god`, combines a 1914 US founding with 69–88.9 million members, without a year, a defined global federation versus US entity, or explanation of the range. The scope mismatch requires resolution; the range itself was not independently verified.
* `united-methodist-church`, `national-baptist-convention-of-america`, `foursquare-church`, `church-of-god-in-christ`, and `pentecostalism` have numeric estimates without observation years. “Members,” baptized members, adherents, confirmed members, and migrants are mixed across the graph. Historical 1986 membership also appears beside recent figures without a common comparison basis.
* `catholic-church` has 1.272 billion labeled 2025/WCD. The [Vatican's 2025 release](https://www.vaticannews.va/en/vatican-city/news/2025-03/pontifical-yearbook-2025-priests-religious-statistics.html) gives 1.406 billion baptized Catholics for **2023**, and its [2026 release](https://www.vaticannews.va/en/vatican-city/news/2026-03/new-data-from-annuario-pontificio-2026-shows-catholics-growing.html) gives just over 1.422 billion for **2024**. This is a verified discrepancy between estimates/definitions, not proof that the WCD number was mistranscribed. Research the WCD definition and reference year before replacing it.

Remedy: store value/range, observation year, geography, population definition, reporting body, and citation separately. Treat an undated website statistic as undated, even if accessed in 2026. Foursquare's current official history supports its approximate 8.8 million global figure but supplies no observation year; that does not make it a dated annual statistic.

### 11. Neutrality needs attribution and consistent standards

`data/sets/presbyterian-us/nodes.json`, `pca.summary`, adopts the denomination's mission language about faithfulness as narrator voice. Its [official about page](https://pcanet.org/about-the-pca/) supports this as self-description, not an independent assessment of faithfulness. The PCA edge's `causes` repeat these aspirations while its `reasons` make stronger allegations about the parent body. Make these fields consistent and attribute the founders' interpretation.

The OPC edge's `causes` includes “rejection of historic doctrines.” The [cited official history](https://www.opc.org/historian.html) verifies the 1936 founding, Machen's leadership, and 1939 name change, but presents a partisan theological evaluation of the parent church. Describe what the departing group alleged and supply contextual evidence rather than presenting the judgment as a settled denomination-wide fact. The OPC website's “nearly eight decades” membership wording is visibly undated historical copy, unsuitable as a current census.

Conversely, neutrality does not require obscuring slavery. `triennial-to-sbc-1845` has a defensible slavery basis: the [SBC's own 1995 resolution](https://www.sbc.net/resource-library/resolutions/resolution-on-racial-reconciliation-on-the-150th-anniversary-of-the-southern-baptist-convention/) acknowledges slavery's role in formation, and ABCUSA's history identifies the missionary slaveholder-appointment conflict. Add this more precise mechanism and direct evidence. PCUS's 1861 split and the 1958/1983 Presbyterian unions are supported at the broad date/participant level by the [Presbyterian Historical Society](https://pcusa.org/historical-society/history-online/history/history-church); this does not verify every motive, figure, or distinctive attached to those records.

## P2 — Coverage, consistency, and maintenance

The README explicitly prioritizes major American Protestant streams and excludes exhaustive global coverage. Missing global traditions are therefore a scope limitation, not automatically defects. Nevertheless, the current view needs an explicit coverage statement so a sparse graph is not mistaken for a complete family tree.

* **Disconnected coverage:** `eastern-orthodox-tradition` and WELS are entirely isolated. Six other nodes have no incoming lineage: Catholic Church, Second Great Awakening, ALC, LCA, EUB, and UPCNA. Some are intentional roots; the merged predecessor bodies show where ancestry research ends. The Orthodox record is stored in `baptist-europe` without a historical relationship, creating a misleading dataset grouping.
* **Major US omissions:** AME, AME Zion, CME, Congregational/UCC branches, Quakers, Anabaptist/Mennonite traditions, and several Reformed/Presbyterian branches are absent. This list is a proposed research backlog, not a finding that each belongs in the initial release. Within existing Methodist coverage, the Global Methodist Church is a particularly material recent omission: its [official launch document](https://globalmethodist.org/wp-content/uploads/2022/03/GM-Church-Who-We-Are.pdf) dates launch to May 1, 2022. Decide a cutoff before expanding.
* **Status inconsistency:** ten nodes are marked `dissolved` without an end year, including Millerism, English Separatists, Second Great Awakening, Methodism in England, and Presbyterian migrations. Some are diffuse movements for which “dissolved” may be inappropriate. Do not invent precise end dates merely to satisfy completeness; use a documented unknown/period convention.
* **Aggregate types:** German territorial churches and Scandinavian state churches are broad collections, not single denominations constituted in 1555/1536. Preserve them as explicitly labeled aggregates or add member bodies and milestone-specific dates. Similar distinctions apply to movements, polity, migrations, and legal denominations elsewhere.
* **Stale documentation:** `data/README.md` still presents US Presbyterian files as the primary dataset; the architecture model still lists old flat storage paths and an example `pcusa → pca` split in 1973, although its own PCUSA example begins in 1983. That example is historically and temporally wrong; the actual PCA parent is PCUS. Fix the example before it seeds new data.

## Checks that passed and what they establish

All 44 discovered JSON files parsed successfully: 39 set entity files, two Presbyterian metadata files, and three common files. Required fields and integer-or-null year checks passed for the six collections. No duplicate IDs were found within those collections. No missing node endpoints, event node/edge references, or citation-to-source references were found. No directed cycles were detected. All citation records have nonempty locator/access-date values. These checks establish machine consistency only; they do not verify names, motives, chronology conventions, or source authority.

## Recommended remediation sequence

1. **Stabilize the integrated snapshot.** Finish the parent's source-bundle/validator work, then run read-only structural checks against raw files and bundle parity. Record counts and a revision identifier. Preserve the current uncommitted work and review historical edits separately.
2. **Close broken evidence references.** Resolve the six missing IDs with real evidence. Make unresolved citations fail validation, including references in key dates. Confirm all shared/set metadata reaches the explorer.
3. **Review high-impact chronology and lineage as one batch.** Prepare proposed changes for ELCA, ABCUSA/Triennial, Pentecostal foundations/adoption, Separatists, and Restoration census recognition, with before/after wording and sources. Have the user review historical claims before applying them.
4. **Agree on semantics.** Document influence versus institutional lineage, aggregate versus denomination, founding versus naming versus effective merger, year/range/approximation, and status conventions. Turn those rules into relationship-aware checks; influence-before-constitution should warn rather than automatically fail.
5. **Attach evidence at claim level.** Start with node dates, all parentage, causal assertions, and numeric statistics; then distinctive labels and key figures. Replace Wikipedia-only support with original/official records and independent historical scholarship where appropriate. Repair fragile locators and separately check inaccessible URLs.
6. **Normalize statistics and neutral language.** Separate global/US entities and statistic definitions, attribute confessional self-description, and document conflicting estimates. Mark unverified values visibly pending review rather than retaining false precision.
7. **Publish a bounded coverage plan.** State geographic/traditional scope and an as-of date; prioritize missing major branches within that scope. Repair isolated nodes/grouping and stale documentation. Refresh generated unknown inventories after approved data changes.

Completion criteria for a fully researched historical reference remain: zero unresolved references; documented date/relationship conventions; all high-impact dates and lineage claims supported by locatable evidence; no unqualified known chronological contradictions; statistics with population/year/geography; attributed disputed interpretations; and a visible, honest coverage statement. The original audit proposed changes only; subsequent user authorization permitted the enrichment and limited corrections documented below.

## Authorized dataset-wide enrichment follow-up

The user expanded the assignment from an audit into substantive enrichment of **every existing node**, including why it formed and what happened afterward, explained beliefs, people and roles, milestones, confessions and other key documents, contextual article links, and navigable successors. This follow-up implements that expanded scope across all 63 nodes rather than treating a sample as completion.

Every node now has `summary`, `formation_narrative`, explanatory `core_beliefs`, structured `key_figures`, `key_dates`, `key_documents`, `further_reading`, `ending_narrative`, `successor_ids`, `profile_scope`, and evidence in `citations`/`profile_citations`. People objects contain name, role, explanatory summary, article/source URL, and citations. Document objects distinguish adopted standards from inherited teaching, illustrative texts, primary records, and later explanations. Reading snippets are editorial descriptions, not purported quotations or automatic extracts from the linked page.

This is complete **profile coverage**, not a claim that every historical detail is now exhaustively researched. Broad movements and aggregates do not acquire fictitious founders, a universal creed, or an invented dissolution date. Where individual leadership or an original constitution remains insufficiently researched, the text says so and provides the established context instead. Inherited membership estimates, some old notes, and Wikipedia-based citations remain separate audit liabilities; new profile citations do not retroactively verify those older fields.

### Changes and evidence decisions

* The six previously unresolved citation IDs now have researched entries with identified sources and locators. The Separatist relationship citation explicitly does **not** validate a split in 1534; that edge's precise year is now unknown. Holiness origins and the Genevan exile congregation are supported by denominational historical material and the Geneva State Archives respectively.
* ELCA operational start and the three institutional merger edges/event now use 1988, while 1987 remains a separate constituting-convention milestone. Existing IDs ending in `1987` are deliberately retained for reference stability. Predecessor `end_year: 1987` still denotes their last full pre-union calendar year and needs an eventual schema-wide date convention.
* The Triennial-to-ABCUSA edge now describes missionary heritage and coordination rather than a direct 1907 renaming. Additional research in the [official successor agency's history](https://internationalministries.org/history/) establishes the American Baptist Missionary Union name in 1846, followed by Foreign Mission Society in 1910 and Board of International Ministries in 1973. The original convention-stage `end_year` is now 1846. The immediate missionary successor is absent from the graph and is proposed below, not falsely equated with ABCUSA.
* Earlier Church of God foundations are distinguished from later Pentecostal influence. The Cleveland influence edge is undated; COGIC's Pentecostal development is dated 1907. The inherited exact National Baptist parentage of COGIC remains explicitly low-confidence with unknown split year.
* The Foursquare direct-split assertion remains an explicitly low-confidence research hypothesis. The verified 1923 ministry beginning and 1927 incorporation steps are explained separately. This is not described as a proven direct denominational split.
* Churches of Christ's 1906 marker is explained as census recognition of a developing separation. The inherited 1926–1971 independent-church range remains a research limit rather than a newly verified exact span.
* English Separatists no longer carry a blanket believer's-baptism distinctive. The PCUSA node no longer carries an unsupported denomination-wide `Barthianist` label. Its constitutional confessions receive a fuller explanation.
* Morton **H.** Smith is explained as the Reformed theologian and PCA founding stated clerk, distinct from Morton Smith the ancient historian. Named entries now include short context and evidence rather than names alone.
* The Church of Scotland's new Book of Confessions is identified as effective January 2026. The rejected proposed 2026 Advent Christian declaration is not presented as adopted doctrine. These checks illustrate why a linked document's institutional status matters as much as its title.
* All 70 relationships now carry a narrative, causes, people, milestone representation, and explanatory reading/context references. Added formation context concerns the target node; it is **not** independent corroboration of every original edge assertion. Existing detailed Presbyterian narratives were preserved. The three longstanding Scottish influence edges still legitimately require different temporal rules from institutional-origin edges.

### Evidence and remaining research boundaries

The new corpus includes official doctrinal statements, historic confessions and catechisms, archival catalogs and records, institutional histories, scholarly research, and contemporary event reporting. Some historical texts are hosted in confessional transcription collections; those collections' editorial interpretation is not treated as the same thing as the primary text. Official accounts of departure or doctrinal fidelity remain attributed viewpoints. The profiles preserve differences among General/Particular Baptists, pre-Baptist Separatists, Holiness and Pentecostal teaching, and constitution versus effective merger.

Source records are not necessarily unique works: some new profile sources duplicate URLs already present under older IDs. This preserves existing consumers and should be followed by a reviewed source-alias/deduplication pass. Counts below are record counts, not counts of independent corroborating witnesses.

The following remain priorities for deeper work: original NBCA and PNBC constitutions; exact adoption/subscription wording of older ALC/LCA and UPCNA standards; full national and territorial histories behind regional Lutheran aggregates; original proceedings behind the now-supported Triennial/Missionary Union transition; fuller reasons and competing-party accounts for Presbyterian and Lutheran conflicts; current statistics with consistent definitions; and original-text editions where only an institutional catalog or retrospective account has been linked. These are substantive research gaps, not categories declared irrelevant to avoid research. The follow-up also replaces unsupported corporate-dissolution labels on nine historical processes with unknown institutional status and explanatory ending narratives.

Existing low-confidence COGIC and Foursquare edges remain visible to avoid silently deleting historical hypotheses; their descriptions now state the limitation. A future publication policy should decide whether such hypotheses are visible by default. Nothing about zero unresolved IDs establishes that those relationships are historically verified.

The parent chat owns the explorer, stylesheet, build script, and validator. Those implementation files were not edited by this enrichment work. The raw source data is the basis of the profile-coverage checks. Bundle rebuilding and UI presentation must use the updated sources and nested records rather than assuming the earlier bundle is current.

## Missing-node and historical-coverage audit

The answer to “are more nodes needed?” is **yes**. Some omissions make existing paths misleading, while others leave major US Protestant families absent. These are proposed additions for review, not new canonical nodes added in this change. Dates below distinguish institutional foundation, earlier roots, naming, and effective union; approximate or unresolved dates must remain approximate rather than becoming false-precision integers.

### Priority A: repair the explanatory structure of existing paths

These are must-address omissions if the current graph is intended to explain the bodies it already contains. In some cases a dated phase, event, or well-labeled aggregate can supply the explanation without creating every possible intermediate node.

| Proposed body or context | Dates and confidence | Why needed; likely links | Evidence |
|---|---|---|---|
| American Baptist Missionary Union and subsequent mission-agency phases | Missionary Union name 1846; Foreign Mission Society 1910; Board of International Ministries 1973 — directly documented | `triennial-convention → missionary-union → foreign-mission-society / International Ministries`. This is the missing agency continuity behind the erroneous direct 1907 ABCUSA transition. Do not model a mission board as the whole denomination. | [International Ministries' own institutional history](https://internationalministries.org/history/) |
| Northern Baptist Convention / American Baptist Convention naming phases | 1907 foundation; 1950 and 1972 names — directly documented | Existing `american-baptist-churches-usa` already represents this continuous body from 1907. Prefer phase labels/milestones or explicitly versioned nodes; do **not** add duplicate simultaneous denominations. Identify the participating mission societies separately. | [ABCUSA history](https://www.abc-usa.org/our-history) |
| General Baptist and Particular Baptist streams | General stream develops from early 1610s English churches; Particular stream develops separately in the 1630s–1640s; exact single start dates inappropriate without a stated marker | Avoid making `early-baptist-amsterdam → baptist-movement` appear to establish one uninterrupted organizational ancestry for every Baptist. Model related streams and their differing salvation/confessional histories. | [Baylor's Baptist history](https://magazine.web.baylor.edu/news/story/2008/baptist-story), [Holmes's early-theology study](https://research-portal.st-andrews.ac.uk/en/publications/when-did-john-smyth-embrace-arminianism-and-was-the-first-baptist/), [1644 primary confession](https://www.1644.church/) |
| Waterlander Mennonite congregation/context in Amsterdam | Present by Smyth's contact around 1609–1610; exact congregation foundation not verified here | A specific Mennonite interlocutor explains Smyth's changed view of his baptism and the divergence from Helwys. Use influence/affiliation relationships, not a universal Mennonite-to-Baptist institutional parentage. A precise congregation name and foundation should be researched before import. | [Smyth/Helwys primary-text collection and introductions](https://www.reformedreader.org/ccc/esbc.htm), [early Baptist research](https://research-portal.st-andrews.ac.uk/en/publications/when-did-john-smyth-embrace-arminianism-and-was-the-first-baptist/) |
| ALC's immediate merger parents | Three bodies united in 1960: the older **American Lutheran Church (1930)**, **Evangelical Lutheran Church** (Norwegian stream), and **United Evangelical Lutheran Church** (Danish stream); Lutheran Free Church joined in 1963 | Add separate parent identities into `american-lutheran-church`, distinguishing its name from the 1930 predecessor. They explain how the present ALC node could form; broad “Scandinavian churches” cannot substitute for these actual organizations. Founding years of the non-1930 parents require exact name/version research. | [ELCA-associated archival description](https://snaccooperative.org/view/60453680), [Luther Seminary predecessor collections](https://www.luthersem.edu/archives/archives-collections/elca-region-3-archives/), [ELCA archive collection policy](https://elcamediaresources.blob.core.windows.net/cdn/wp-content/uploads/Collection_Development_Statement.pdf) |
| LCA's four immediate merger parents | Union effective 1962; predecessor foundation dates should be checked individually | Add **United Lutheran Church in America**, **Augustana Evangelical Lutheran Church**, **American Evangelical Lutheran Church**, and **Suomi Synod / Finnish Evangelical Lutheran Church** as parents of `lutheran-church-in-america`. This also prevents confusion between the Danish American Evangelical Lutheran Church and the later Association of Evangelical Lutheran Churches, both abbreviated AELC. | [Augustana historical study](https://augustanaheritage.augustana.edu/Augustana-and-Lutheran-Identity-in-America.pdf), [contemporary statutory recognition of the four names](https://www.cga.ct.gov/Current/pub/chap_598.htm) |
| Evangelical Church and United Brethren in Christ | Their union created EUB in 1946; United Brethren organization in 1800 and the Evangelical Church's 1922 union should be checked against the original chronology before assigning exact stage IDs | Both are needed as merger parents of `evangelical-united-brethren-church`. Earlier Evangelical Association and United Evangelical stages may be added in a second layer. Do not connect eighteenth-century individual founders directly to a supposedly new 1946 theology. | [GCAH EUB historical chronology](https://archives.gcah.org/server/api/core/bitstreams/15b598c2-a84f-4d60-ad40-16beb9d9d07a/content), [UMC family tree](https://www.umc.org/en/content/the-roots-of-the-united-methodist-family-tree-digging-deeper) |
| Associate Presbyterian Church and the northern Associate Reformed Presbyterian body | Union 1858 — directly documented; the latter's separately cataloged 1839–1858 name-stage and older origins must be distinguished | Supply the two actual parents of `upcna`. Do not merge the continuing southern ARP tradition into the northern body's 1858 ending. The previous shorthand “Reformed Presbyterians” hides a material organizational distinction. | [Presbyterian Historical Society administrative history](https://pcusa.org/es/historical-society/collections/research-tools/guides-archival-collections/rg-209), [PHS authority record](https://catalog.history.pcusa.org/cgi-bin/koha/opac-authoritiesdetail.pl?authid=6496), [PCA historical explanation](https://thisday.pcahistory.org/2020/09/september-15-presbyterians-in-america-part-7/) |
| PCUSA Old School and New School branches; southern New School / United Synod | Split actions 1837 and separate assemblies from 1838; northern reunion 1869; southern New School withdrawal 1857; the later southern union needs separately verified dating | The current `pcusa-1789 → pcus` path conceals the branch from which the southern church actually separated. Add versioned branches or at least context nodes/events explaining Old/New School and sectional developments. Retain the broad continuous PCUSA identity only with explicit phase semantics. | [Original General Assembly minutes index](https://www.pcahistory.org/digital/minutes/pcusa.html), [PHS Civil War exhibit](https://pcusa.org/historical-society/exhibits/presbyterians-and-civil-war-witnesses-great-moral-earthquake), [OPC historical discussion of 1857 and 1869](https://opc.org/new_horizons/NH05/07d.html) |
| Colonial synod stages between the 1706 presbytery and 1789 assembly | Synod of Philadelphia 1717 — archival record; Old/New Side division and reunion require their own dated phases | The current long continuation edge skips the institutions that converted a presbytery into a national church. At minimum add a synod phase and explain the revival-related division rather than implying an unchanged 1706 body directly became the 1789 assembly. | [PHS original minutes catalog](https://catalog.history.pcusa.org/cgi-bin/koha/opac-detail.pl?biblionumber=65091) |
| Irish Presbyterian / Ulster institutions | Carrickfergus presbytery 1642; General Synod of Ulster 1690 — official historical-society timeline | Makemie's Irish origin and Ulster migration cannot be adequately explained by a single direct Church of Scotland-to-America edge. Add Irish presbyterial/synod context with migration and influence links, not a claim that all migrants belonged to one institution. | [Presbyterian Historical Society of Ireland timeline](https://presbyterianhistoryireland.com/history/timeline-for-presbyterianism-in-ireland/) |
| Holiness antecedent and Pentecostal-adoption phases for COGIC and Cleveland | Christian Union 1886; COGIC name 1897; Mason's Pentecostal turn 1907 — directly documented | A separate node is not always necessary: dated phases/events can distinguish early institutions from later teaching. If phase nodes are chosen, connect them by continuation and date adoption separately. The earlier/future-parent contradiction must not return when the graph is expanded. | [Church of God history](https://churchofgod.org/about/a-brief-history-of-the-church-of-god/), [COGIC history](https://www.cogic.org/about-us/our-history/) |
| Church of Christ (Holiness), USA / Jones's non-Pentecostal trajectory | Separation over Pentecostal teaching 1907; exact later naming/incorporation needs primary verification | The COGIC profile explains a two-sided division but the other branch vanishes from the graph. A researched node would show that the alternative Holiness stream continued, rather than suggesting all earlier followers adopted Mason's position. | [COGIC founder history](https://www.cogic.org/about-us/our-founder/), [Tennessee Historical Society encyclopedia account](https://tennesseeencyclopedia.net/entries/church-of-god-in-christ-cogic/) |
| ACNA's Canadian and multi-jurisdictional contributors | ACNA constitution 2009; contributors have different earlier dates | Existing `tec-to-acna-2009` cannot stand for the whole formation coalition. Research the Anglican Church of Canada departures, Common Cause Partnership, Reformed Episcopal participation, and relevant overseas jurisdictions. Represent participation and influence carefully; do not label all contributing bodies dissolved or absorbed. | [Duncan's primary founding retrospective](https://anglicanchurch.net/wp-content/uploads/2017/11/Abp-Duncan-Address.pdf), [ACNA foundational declarations](https://anglicanchurch.net/wp-content/uploads/2026/01/Fundamental-Declarations-of-the-Province-with-Explanatory-Notes.pdf) |

### Priority B: major omissions inside the stated US Protestant scope

These should be in the next reviewed coverage increment if “major American Protestant streams” remains the product claim. They are not all prerequisites for rendering the present graph, but their absence creates a material imbalance. Proposed links below are research directions; they should be encoded only after individual parentage and institutional scope have been checked.

| Proposed nodes | Dates / uncertainty | Rationale and likely relationships | Authoritative starting evidence |
|---|---|---|---|
| African Methodist Episcopal Church | 1816 organization; earlier Philadelphia congregation/history distinct | Add a branch from American Methodist life explaining racial exclusion and Black self-government. Current Methodism omits a major independent Black institutional tradition while other families include Black conventions. | [National Archives account of Richard Allen and AME formation](https://rediscovering-black-history.blogs.archives.gov/2021/06/09/richard-allen/), [AME district history](https://www.amec10.org/our-history) |
| African Methodist Episcopal Zion Church | New York roots 1796; separate organization conventionally 1821 | Distinguish it from AME: separate New York origins, leadership, and development. Connect to Methodist context rather than treating “AME” as one denomination with two labels. | [North Carolina encyclopedia](https://www.ncpedia.org/religion/african-methodist-episcopal-zion-church), [ARDA historical timeline](https://www.thearda.com/us-religion/history/timelines/entry?eid=179&etype=1) |
| Christian Methodist Episcopal Church | December 16, 1870 — official history | Add `methodist-episcopal-church-south → CME`, explaining post-emancipation organization rather than allowing the southern story to jump directly from slavery to the 1939 union. | [CME official history](https://thecmechurch.org/about-us/) |
| United Church of Christ, Congregational Christian Churches, Evangelical and Reformed Church | UCC 1957; predecessor unions 1931 and 1934 — check each constituent phase before import | Adds the missing Congregational/Reformed mainline stream. Model the two direct 1957 merger parents and then earlier Congregational, Christian, German Evangelical, and Reformed contexts. This also supplies an important non-Baptist outcome of English dissent. | [UCC history](https://www.ucc.org/who-we-are/about/history/), [UCC explanation of its two merger parents](https://www.ucc.org/domestic-policy/ourfaithourvote_about/about-us_what-is-the-united-church-of/) |
| Dutch Reformed / Reformed Church in America and Christian Reformed Church | RCA roots 1628, incorporation 1819, current name 1867; CRC separation 1857 | Current Reformed history is almost entirely Presbyterian. Add Dutch roots and RCA/CRC as distinct bodies; clarify roots versus incorporation and name dates. Proposed `Dutch Reformed context → RCA`, with a sourced RCA-to-CRC separation. | [RCA history](https://www.rca.org/about/history/), [joint historical account](https://rca.org/wp-content/uploads/2014/10/Synod2014-ConciseHistory-RCA-CRC.pdf), [CRC history](https://www.crcna.org/welcome/history) |
| Anabaptist movement and selected Mennonite streams | January 1525 Zurich baptisms as one conventional milestone; Dutch and other streams developed separately | Needed both for major European-root balance and the existing Smyth/Mennonite narrative. Do not equate all Anabaptists with one later Mennonite denomination. Stage Swiss Brethren, Dutch Mennonite, Hutterite, Amish, and US denominational specifics by relevance rather than adding one misleading universal body. | [Mennonite World Conference historical account](https://mwc-cmm.org/en/stories/how-mennonites-came-be/), [Mennonite Church USA anniversary account](https://www.mennoniteusa.org/anabaptism-at-500-anniversary-event-looks-back-to-live-forward/) |
| Religious Society of Friends / Quaker movement | 1652 conventional emergence marker, not universal incorporation date | Adds a major English dissenting stream and US religious-liberty/settlement history absent from the Baptist-centered English dissent path. Later yearly meetings and branches should not be treated as one centrally governed denomination. | [Quakers in Britain history](https://www.quaker.org.uk/history-of-quakers), [George Fox University historical explanation](https://www.georgefox.edu/about/history/quakers.html) |
| Global Methodist Church | May 1, 2022 launch; 2024 convening conference | A graph containing current UMC identity needs the recent separation explained. Proposed departure/origin relationships must distinguish joining congregations, continuing UMC, and other independent outcomes. It is not the terminal successor of the entire UMC. | [GMC Book of Doctrines and Discipline](https://globalmethodist.org/wp-content/uploads/2025/01/2024-Book-of-Doctrines-Discipline-FINAL-15JAN2025.pdf), [GCAH contextual history resource](https://umhistoryhub.teachable.com/courses/1737784/lectures/39279888) |
| Evangelical Presbyterian Church and ECO | EPC 1981; ECO January 2012 | Current US Presbyterian coverage omits important later evangelical departures while giving PCA and OPC considerable attention. EPC's founding predates the 1983 PCUSA reunion, so a simple edge from a 1983 parent would be anachronistic; research the UPCUSA/PCUS contributors. ECO can link to the later PCUSA context with continuing-parent semantics. | [EPC official account of its founding pillars](https://epconnect.org/threecircles/), [EPC confessional history](https://epconnect.org/about/beliefs/), [ECO official history](https://eco-pres.org/our-story/) |
| Cumberland Presbyterian and related continuing Reformed bodies | Cumberland 1810 is a documented starting point; dates of related branches need separate research | Adds a significant revival/ordination/confessional dispute missing from the direct PCUSA lineage. Continuing ARP and Reformed Presbyterian traditions also need distinct representation so the UPCNA merger does not erase them. | [PCUSA historical family-connections study](https://www.presbyterianmission.org/sites/default/files/migrate/documents/presbyterian_family_connections_ocr_2mb.pdf), [PHS church history](https://pcusa.org/historical-society/history-online/history/history-church) |

Other in-scope backlog candidates include Free Methodist/Wesleyan bodies, Oneness Pentecostalism and UPCI, Church of God of Prophecy, Baptist groups outside the existing conventions, newer Lutheran departures, and nondenominational/charismatic networks. Their omission should be disclosed, but exact new-node dates and parentage are **not verified by this audit** and are not proposed as ready-to-import records.

### Priority C: optional expansion beyond the current focus

Ancient church context, Oriental Orthodox churches, the Church of the East, detailed Eastern Orthodox jurisdictions, Catholic Eastern churches, the full global Anglican Communion, and region-by-region worldwide Protestant histories would improve a comprehensive Christian-history product. They are not equivalent to missing merger parents inside an already displayed US Protestant path. In particular, filling Orthodox coverage with one isolated 1054 node while treating the Catholic node as the ancestor of nearly everything is a perspective-laden simplification; either bound the product clearly to the Reformation/US scope or plan a separately researched ancient/global layer.

Do not create an “undivided church” node with an invented single founding/end date merely to make the tree look connected. Early divisions, different communion claims, and traditions' own accounts require a reviewed ontology. Likewise, “evangelical,” “mainline,” revival eras, migration, and polity are not interchangeable with corporate denominations.

### Concrete import sequence and acceptance test

1. Review the agency/phase distinction for the Triennial lineage, the ALC/LCA/EUB/UPCNA merger parents, and Old/New School Presbyterian phases. These repair existing explanatory paths before adding breadth.
2. Add the three Black Methodist branches and the UCC/direct merger parents. This closes the most conspicuous balance gaps without pretending to be exhaustive.
3. Add Dutch Reformed, Anabaptist/Mennonite, Quaker, Irish Presbyterian, and General/Particular Baptist context, with explicit aggregate/phase rules.
4. Add current-era GMC/EPC/ECO coverage and remaining selected branches under a declared historical cutoff. Then plan optional global expansion separately.

Each proposed node needs an unambiguous identity, a defined date basis, a sourced formation/ending narrative, direct relationship evidence, and the same rich profile fields as current nodes. Every merger must account for all immediate partners or explicitly declare omitted partners. Every apparent direct origin should be checked for skipped institutions. A newly added split-off must not automatically acquire a terminal-successor link from a still-active parent. Recommendations here do not add new node IDs or change the current count of 63.


## Final validation and per-node completion matrix

Raw data and rebuilt bundle contain **63 nodes, 70 edges, 37 events, 197 source records, and 403 citation records**. The node profiles contain 119 contextual people entries, 96 document entries, and 212 article previews. 16 profiles link to supported existing successors. No new canonical nodes were added.

The existing build script completed, and `node scripts/validate-data.cjs` passed with zero unresolved references. Additional checks verified every requested profile field, the minimum substantive formation/ending explanations, complete person/document/article objects, all nested citation references, all successor IDs, graph and event links, and exact value parity between raw JSON and the generated bundle. These are coverage and consistency checks, not automated proof of historical truth or a complete live-URL audit.

Every row has a sourced formation explanation and an ending/continuation explanation. B/P/M/D/R are the counts of explained beliefs, contextual people, milestones, documents, and reading previews. A count is evidence of coverage, not a quality score. Qualifications distinguish inherited/illustrative standards and real research gaps from categories that do not apply.

| Node ID | Why formed / what happened | B / P / M / D / R | Successor IDs | Scope or remaining qualification |
|---|---|---|---|---|
| `millerism` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `seventh-day-adventist-church` | Covered / covered | 3 / 3 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `advent-christian-church` | Covered / covered | 3 / 1 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-god-seventh-day` | Covered / covered | 3 / 1 / 3 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `english-reformation` | Covered / covered | 3 / 3 / 3 / 2 / 4 | `church-of-england` | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-england` | Covered / covered | 3 / 2 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `episcopal-church` | Covered / covered | 3 / 2 / 3 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `anglican-church-in-north-america` | Covered / covered | 3 / 1 / 1 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `english-separatists` | Covered / covered | 3 / 3 / 2 / 1 / 2 | None asserted | Specific 1596 community text; no universal Separatist creed. |
| `early-baptist-amsterdam` | Covered / covered | 3 / 2 / 2 / 2 / 4 | `baptist-movement` | Introductory sourced profile; document status and diversity qualified in text. |
| `eastern-orthodox-tradition` | Covered / covered | 3 / 1 / 2 / 1 / 3 | None asserted | Ancient representative teacher; no single 1054 founder. |
| `baptist-movement` | Covered / covered | 3 / 2 / 2 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `triennial-convention` | Covered / covered | 3 / 2 / 4 / 1 / 3 | None asserted | Original 1814 proceedings still needed; 1846 successor agency verified. |
| `southern-baptist-convention` | Covered / covered | 3 / 1 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `american-baptist-churches-usa` | Covered / covered | 3 / 1 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `national-baptist-convention-usa` | Covered / covered | 3 / 1 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `national-baptist-convention-of-america` | Covered / covered | 3 / 1 / 1 / 1 / 2 | None asserted | Original own constitution not located; opposing 1917 account labeled as such. |
| `progressive-national-baptist-convention` | Covered / covered | 3 / 2 / 1 / 1 / 2 | None asserted | Official resolutions supplied; original constitution still a research priority. |
| `venture-church-network` | Covered / covered | 3 / 1 / 2 / 1 / 2 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `second-great-awakening` | Covered / covered | 3 / 3 / 1 / 1 / 2 | None asserted | Era/network; documents illustrative, no universal constitution. |
| `holiness-movement` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Family of networks; Nazarene text illustrates one stream. |
| `restoration-movement` | Covered / covered | 3 / 4 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `christian-church-disciples-of-christ` | Covered / covered | 3 / 2 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `churches-of-christ` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `independent-christian-churches` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-the-nazarene` | Covered / covered | 3 / 2 / 4 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `lutheran-reformation` | Covered / covered | 3 / 2 / 3 / 3 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `german-lutheran-territorial-churches` | Covered / covered | 3 / 2 / 3 / 2 / 3 | None asserted | Aggregate; territorial organization/adoption needs expansion. |
| `scandinavian-lutheran-state-churches` | Covered / covered | 3 / 2 / 2 / 2 / 4 | None asserted | Aggregate; national foundations/adoptions vary. |
| `lutheran-church-missouri-synod` | Covered / covered | 3 / 1 / 2 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `wisconsin-evangelical-lutheran-synod` | Covered / covered | 3 / 1 / 1 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `american-lutheran-church` | Covered / covered | 3 / 1 / 2 / 2 / 4 | `evangelical-lutheran-church-in-america` | Inherited standards; exact original subscription constitution needs comparison. |
| `lutheran-church-in-america` | Covered / covered | 3 / 1 / 2 / 2 / 4 | `evangelical-lutheran-church-in-america` | Inherited standards; original 1962 constitution needs comparison. |
| `association-of-evangelical-lutheran-churches` | Covered / covered | 3 / 2 / 3 / 2 / 4 | `evangelical-lutheran-church-in-america` | Founding report and successor convention; original 1976 full constitution needed. |
| `evangelical-lutheran-church-in-america` | Covered / covered | 3 / 1 / 2 / 3 / 5 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `methodist-movement-england` | Covered / covered | 3 / 2 / 2 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `methodist-episcopal-church` | Covered / covered | 3 / 3 / 2 / 2 / 4 | `methodist-church` | Introductory sourced profile; document status and diversity qualified in text. |
| `methodist-episcopal-church-south` | Covered / covered | 3 / 2 / 3 / 1 / 3 | `methodist-church` | Andrew explains dispute; fuller founding proceedings needed. |
| `methodist-protestant-church` | Covered / covered | 3 / 2 / 3 / 1 / 3 | `methodist-church` | Reforming leaders sourced; original constitutional text needs comparison. |
| `methodist-church` | Covered / covered | 3 / 1 / 2 / 1 / 3 | `united-methodist-church` | Corporate union; Wesley is a theological ancestor, not sole union founder. |
| `evangelical-united-brethren-church` | Covered / covered | 3 / 3 / 2 / 1 / 3 | `united-methodist-church` | Introductory sourced profile; document status and diversity qualified in text. |
| `united-methodist-church` | Covered / covered | 3 / 3 / 1 / 3 / 5 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `pentecostalism` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Diverse movement; AG text is one stream, not a universal creed. |
| `assemblies-of-god` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-god-cleveland` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-god-in-christ` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | National Baptist parentage remains low-confidence. |
| `foursquare-church` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Institutional AG split remains low-confidence. |
| `catholic-church` | Covered / covered | 3 / 2 / 2 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `swiss-reformed-zurich` | Covered / covered | 3 / 2 / 2 / 2 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `genevan-reformed` | Covered / covered | 3 / 2 / 2 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `english-congregation-geneva` | Covered / covered | 3 / 2 / 2 / 1 / 2 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `scottish-reformation` | Covered / covered | 3 / 2 / 2 / 1 / 3 | `church-of-scotland` | Introductory sourced profile; document status and diversity qualified in text. |
| `church-of-scotland` | Covered / covered | 3 / 2 / 4 / 3 / 5 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `presbyterian-polity-scotland` | Covered / covered | 3 / 2 / 3 / 2 / 3 | None asserted | Books of Discipline linked through official study; original editions desirable. |
| `presbyterian-migrations-america` | Covered / covered | 3 / 1 / 2 / 1 / 3 | None asserted | Demographic process; no corporate ending or migration-wide creed. |
| `presbyterian-polity-founding-context` | Covered / covered | 3 / 1 / 2 / 1 / 3 | `pcusa-1789` | Organizational context; exact first meeting date uncertain. |
| `pcusa` | Covered / covered | 3 / 2 / 3 / 2 / 4 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `pca` | Covered / covered | 3 / 2 / 2 / 2 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `opc` | Covered / covered | 3 / 1 / 4 / 1 / 3 | None asserted | Introductory sourced profile; document status and diversity qualified in text. |
| `pcus` | Covered / covered | 3 / 2 / 5 / 1 / 3 | `pcusa` | Inherited confession; exact PCUS revision/subscription history needs comparison. |
| `pcusa-1789` | Covered / covered | 3 / 2 / 6 / 1 / 3 | `upcusa` | Introductory sourced profile; document status and diversity qualified in text. |
| `upcusa` | Covered / covered | 3 / 3 / 5 / 2 / 4 | `pcusa` | Introductory sourced profile; document status and diversity qualified in text. |
| `upcna` | Covered / covered | 3 / 3 / 4 / 1 / 4 | `upcusa` | Merger parents verified; full original union standards need comparison. |
