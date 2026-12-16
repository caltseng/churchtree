# RFC: Time-aware relationship timeline library

**Status:** Historical RFC, not the shipped contract or an approved implementation plan.
**Case-study revision:** `63801cfa1944071b280a14553accefe76ab230ca`.
This document authorizes neither a library implementation nor replacement of Main
Branch's renderer. P0 means proposed MVP requirement; P1 means follow-on.
Architecture, defaults and unresolved choices below are recommendations.
See the [current product scope](product-spec.md#church-history-and-country-timelines)
and [renderer contract](../architecture/README.md#graphiti-rendering) for what shipped.

## Proposition and boundaries

Build a domain-neutral **time-aware relationship graph**: truthful chronology,
readable density, branching and merging, and navigation that preserves context.
Readers should discover connections across centuries without confusing visual
grouping with ancestry or uncertainty with duration.

The primary case is ChurchTree/Main Branch, not a universal product survey.
Generalization should also accommodate organizational histories, scientific
developments or other dated chronologies without church-specific vocabulary.
Non-goals are Gantt scheduling, task/dependency editing, resource allocation,
historical ingestion or scraping, a CMS, hosted accounts, and automated claims of
historical truth or causation.

## Observed needs and evidence

These are source observations from the case-study revision, not claims that the
proposed contract shipped or that this review independently exercised every browser scenario.
Paths below are relative to this document.

| Evidence | Current behavior or constraint |
| --- | --- |
| [Product specification](product-spec.md), **Current experience**; [user scenarios](../user-scenarios.md), GRAPH-02, TIME-01 through TIME-03 | Proportional vertical/horizontal views coexist with nonproportional Compact lineage; readers need splits, mergers, meaningful clusters and retained date context. Scenarios express acceptance expectations, not certification. |
| [Data model](../architecture/data-model.md), **Semantics** | Multiple parents/children, dated edges, influence distinct from parentage, precise citation locators and active/ended/unknown distinctions. Canonical denomination nodes currently require integer start years. |
| [Temporal model](../../app/shared/timeline-model.js), `cluster`, `connections`, `branchLanes`, `timelineLanes` | Screen-space distance and partitions drive grouping; relationships aggregate between groups. Same-cluster edges are skipped. Church family ordering and special IDs remain embedded. |
| [Vertical renderer](../../app/shared/timeline.js), `draw`, `fit`, returned controls; [horizontal renderer](../../app/shared/horizontal-timeline.js), `draw`, `domain`, `zoom`, `fit` | Linear time scales, interval presentation hooks, fixed clustering gaps of 54/225 pixels, callbacks and snapshot/reveal/destroy controls. These are not rendered-bound collision guarantees; SVG IDs and horizontal state are not instance-isolated. |
| [Explorer](../../app/church-history/explorer.js), `renderTimeline`, `changeOrientation`, `showEdge`; temporal model `touch` | Domain snapshots bridge orientation changes; groups expose member selection; edge details and touch rebasing/suppression provide useful interaction precedents. Browser globals and page-owned controls are application coupling. |
| [Historical dates](../../app/shared/historical-dates.js), `period`, `bounds`, `label`; [country controller](../../app/country-history/controller.js), node mapping, `filtered`, `presentation` | Current country timelines already adapt year/month/day dates, duration/uncertain/unknown kinds, custom category lanes and unplaced records. Normalized fractional-year coordinates do not establish an arbitrary-calendar elapsed-time contract. |
| [Model tests](../../app/church-history/test-timeline-model.cjs); [country date tests](../../app/country-history/test-data.cjs), first test | Existing assertions cover membership conservation, same-date grouping, aggregation, branching, calendar validation and unknown bounds; they are narrower than the proposed library release bar. |

The previously discussed `docs/second-historical-timeline.md` is absent at this
revision. Its described future participants and cross-link capabilities are not
evidence of shipped support. Current country code, rather than that missing guide
or older bucket/force-layout descriptions, informs this RFC.

## Proposed MVP requirements

Each P0 item includes observable acceptance obligations. Evidence references point
to the observations above; requirements intentionally exceed current behavior.

### P0-01: Domain-neutral records and relationships

Accept stable IDs for entities, point events, lifespan intervals, groups/lanes and
typed directed relationships. Permit multiple parents and children; relationship
dates are independent of foundation dates. Category membership is not ancestry.
Separate structural lineage from influence/cross-links so the latter cannot alter
structural layout. Preserve arbitrary host metadata through typed adapters or
accessors, including citation locators.

**Accept when:** a continuing parent can split, several predecessors can merge,
and foundation, relationship, ending and origin-context dates remain distinct
through updates and selection. Unknown endings never imply ongoing existence.
Evidence: data-model semantics and country `presentation`.

### P0-02: Honest temporal semantics

Both orientations must use proportional elapsed time over a documented supported
calendar range. Distinguish an actual interval, an uncertain placement window,
partial precision and an approximate date; one ambiguous start/end pair is
insufficient. Support year/month/day precision with explicit calendar, boundary
inclusivity and date interpretation, independent of the viewer's timezone.
Preserve original date values and qualifications.

**Accept when:** equal elapsed spans have equal distances in either orientation;
labels may move with leaders but temporal anchors never move to resolve collisions.
Lifespan, ongoing/unknown end and uncertainty are visually and accessibly distinct.
Undated records remain reachable in an unplaced/list view, never assigned fake
years. Unsupported dates produce diagnostics. Evidence: renderer scales and
historical-date helpers; their present limits are not the library contract.

### P0-03: Relationship-aware, repeatable layout

Show splits diverging and mergers converging from every represented parent;
a split does not terminate its parent. Separate caller-ordered category tracks
from topology-driven branch lanes. Produce deterministic layout for identical
inputs/options and minimize unnecessary movement during zoom/filtering.

**Accept when:** edges retain inspectable identities and route around labels;
influence is distinguishable from continuation without color alone. Hiding an
intermediate ancestor either omits its path explicitly or shows labeled collapsed
context retaining original relationships, never a falsely direct relationship.
Evidence: `branchLanes`, `timelineLanes` and GRAPH-02; routing and filtering
guarantees are generalization requirements.

### P0-04: Semantic zoom without data loss

Base collision decisions on screen-space rendered bounds, including actual fonts
and wrapping, rather than fixed year buckets. Group only compatible
lanes/partitions. Allow host-provided meaningful titles; expose counts and actual
date ranges. A cluster is a presentation object, never a domain entity.

**Accept when:** every in-scope member appears exactly once, every member remains
inspectable even at maximum zoom, and aggregate connections retain types, counts
and original IDs. Internal edges remain accessible through details even when not
drawn. Expansion preserves dates and membership; repeated small threshold
crossings do not cause distracting flicker. Geometry, hysteresis and exact
deterministic algorithm remain implementation decisions.
Evidence: `cluster`, `connections` and model tests; internal-edge access is a gap.

### P0-05: Context-preserving viewport and state

Vertical/horizontal views share data, filters, selection and semantics. Preserve
the visible time domain, not raw zoom factor, across orientation, resize and
host detail-panel changes, subject to reported limits. Provide pan, zoom, fit,
reset and reveal-by-ID; reject invalid ranges explicitly.

**Accept when:** pointer/pinch zoom preserves its temporal anchor; callbacks
report the actual resulting domain. State serialization has a documented stable
schema for host history/deep links. Dataset updates follow documented clamp/reset
rules and report selection invalidation instead of inheriting stale globals.
The host, not the library, owns routing.
Evidence: explorer `changeOrientation`, renderer controls and horizontal state.

### P0-06: Predictable input

Support mouse/trackpad, relevant native scrolling, one-finger pan, two-finger pinch
and finger-transition/cancellation rebasing. Expose keyboard and button-operable
earlier/later, zoom and fit actions. Distinguish activation from gestures.

**Accept when:** pinch reversal, finger addition/removal and cancellation never
cause an uncommanded jump or accidental detail activation. Intercept gestures
only within the component; browser zoom and page navigation remain available
outside it. Respect reduced motion. Evidence: `touch`, renderer zoom handlers,
MOBILE-03 and GRAPH-04.

### P0-07: Accessible reading and focus

All records, relationships and evidence affordances must be reachable without
dragging, hovering, color discrimination or precise pointing. Supply a
host-composable list/table contract covering culled, clustered and undated data.
Announce dates, uncertainty and group counts meaningfully.

**Accept when:** keyboard users reveal/select nodes, edges and groups and return
from details with sensible focus. Reflow/reclustering never silently loses focus:
retain the target or announce and focus its replacement. Controls have accessible
names, visible focus, sufficient contrast and logical order. Target WCAG 2.2 AA;
neither this RFC nor current emulation constitutes conformance certification.
Evidence: user scenarios and country text-view precedent.

### P0-08: Responsive, composable presentation

Prioritize the graph at 320px portrait and short landscape while supporting
desktop split resizing. Retain date/lane context and prevent unintended page-wide
overflow. Wrap/truncate labels without losing reachable full accessible text.
Use semantic theme tokens and non-color relationship cues.

**Accept when:** host-composed compact controls and details remain keyboard/touch
usable in both orientations at narrow and desktop sizes. The library imposes no
site header or router. Default text rendering is DOM-safe; custom renderers have
explicit escaping/trusted-content responsibilities. Evidence: MOBILE-04,
DESKTOP-01 and renderer label/presentation hooks.

### P0-09: Integration and lifecycle contract

Publish a typed public contract for data adapters, node/group/edge selection and
view-change callbacks, plus fit/reveal/state/update/destroy operations. Support
static applications without a backend, login, required CDN or telemetry.

**Accept when:** two instances mount, resize, update and destroy independently;
listeners, observers and owned DOM are cleaned up, IDs do not collide, and no
shared mutable globals leak state. Hosts own editorial content, search, sourcing
and routing; metadata survives round-trips and supports accessible evidence/detail
affordances. Evidence: existing renderer contracts and their global-state limits.

### P0-10: Diagnostics and total states

Report duplicate IDs, dangling endpoints, invalid ranges, unsupported dates and
structural invalidity with offending IDs/fields. Document a structural-cycle
policy separately from permitted nonstructural cycles. Never silently discard
records or infer causation from temporal proximity.

**Accept when:** malformed input has actionable errors and documented atomic
update behavior; empty, filtered-empty and all-undated inputs produce usable
navigation/reading states. Unsupported structures are explained, not partially
rendered as success. Evidence: data validation, historical-date errors and
renderers' no-dated states.

### P0-11: Measured reliability and scale

Provide deterministic fixtures and invariant tests for chronology, membership,
relationship identity and state, plus real browser interaction coverage.
Use viewport culling and efficient hit testing without removing list/keyboard
access; implementation strategy remains open.

**Accept when:** reproducible benchmarks publish hardware, browser, viewport,
record/edge counts and density for proposed 100/1,000/10,000-record tiers,
including dense, deep and branching graphs. Record first usable render and
frame/input latency. These are proposed workload targets, not observed capacity
or speed promises; guaranteed limits and numeric latency budgets remain open
until measured. Evidence: existing small model tests motivate stronger coverage.

## Follow-on scope and open decisions

**P1-01:** Offer explicitly labeled nonproportional compact lineage if demand
justifies it; never substitute it silently for proportional time.
**P1-02:** Consider finer-than-day precision, BCE/year-zero conventions and
additional calendars only through explicit semantics and compatibility tests,
not inferred support.
**P1-03:** Add framework-specific adapters or advanced layouts after the core
contract stabilizes; none is necessary for MVP.

Recommend a framework-neutral typed core separating temporal normalization,
topology, clustering and state from a browser renderer and host composition.
This is not a decision for a framework, SVG, Canvas, D3 or an exact algorithm.
Before implementation, resolve the supported calendar/range, structural-cycle
policy, temporal boundary conventions, serialization versioning and rendering
technology. Recommend one documented date interpretation and deterministic
ordering by default; do not silently guess when input needs a different one.

## Acceptance scenario matrix

Run graph scenarios in both orientations unless inherently nonvisual.

| Scenario | Required outcome | Requirement IDs |
| --- | --- | --- |
| A: Split and merge | Parent splits into two and continues; multi-predecessor merger loses no parent or invents an ending. | P0-01, 03 |
| B: Thirty same-date entries | All remain inspectable; no fabricated offsets to temporal anchors. | P0-02, 04, 07 |
| C: Sparse centuries, dense recent period | Zoom expands groups without changing dates or membership. | P0-02, 04, 11 |
| D: Zoom, rotate, resize, toggle details | Actual visible domain and selection persist within documented limits. | P0-05, 08 |
| E: Reverse/cancel pinch, change fingers | No jump/accidental selection; outside browser zoom remains available. | P0-06 |
| F: Lifespan, uncertainty, unknown dates | Distinct meanings/announcements; undated items stay listed. | P0-01, 02, 07, 10 |
| G: Narrow keyboard-only exploration | Node/edge/group reveal and detail focus return work at 320px. | P0-07, 08 |
| H: Two independent instances | Updating/destroying one leaves the other functional and unchanged. | P0-09 |
| I: Filter out intermediates | No invented direct ancestry; collapsed context remains explicit. | P0-03, 04 |

## Proposed MVP release bar

Release only after every P0 criterion and A-I fixture passes, including desktop,
320px portrait and short-landscape browser checks, keyboard/focus review,
reduced-motion checks and real touch/assistive-technology evaluation with
limitations recorded. Establish measured supported scale and public budgets;
publish benchmark results rather than unsupported performance claims.

Recommend an installable package, documented license choice (not selected here),
typed/versioned API and compatibility policy, contributor guide, reproducible
tests/examples, and two examples: church lineage and a non-church dated chronology.
Document unsupported cases and migration boundaries. No new dataset, hosted
service or Main Branch renderer migration is a release prerequisite of this RFC.
