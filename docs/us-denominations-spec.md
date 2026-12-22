# U.S. denominations explorer

Intent, caveats and non-goals for `/us-denominations/`. The
[route data contract](../app/us-denominations/README.md) owns inputs, source
reconciliation and reuse boundaries; `view.js`, `controller.js` and the
browser tests (`test-browser.cjs` with its `test-browser-*.cjs` scenario
modules) in that folder are the source of truth for behavior.

## Intent

Answer “How common are different U.S. religious affiliations, and what
denominations can I see within them?” using Pew Research Center's 2023–24
Religious Landscape Study (adult self-identification, 50 states and D.C.).
Pew's [October 2026 update](https://www.pewresearch.org/religion/2026/10/28/religion-remains-stable-in-the-us-with-mixed-signals-for-young-adults/)
gives newer broad context only; annual polling lacks
[denominational detail](https://www.pewresearch.org/religion/2025/02/26/decline-of-christianity-in-the-us-has-slowed-may-have-leveled-off/).

The route is standalone and linked from home. It offers **Families and
denominations** (default), **Protestant traditions**, **Religious service
attendance** and **affiliations within demographics**. It measures contemporary
affiliation, never historical lineage, and leaves timeline files untouched.

## Data caveats

- The primary value is always a share of **U.S. adults**, at every depth. A
  secondary within-parent share (e.g. SBC is about 37% of Baptists, 4.4 ÷ 12.0)
  is allowed only for same-wave numeric affiliation rows with a verified subset
  relationship, never whole-percent cells below 10%; round to whole percent,
  disclose rounded inputs and label both fields.
- Distinguish numeric estimates, published thresholds (e.g. `<0.3%`) and
  unavailable or suppressed rows. Only numeric values get slices, bars or ratios.
- Partial children are **Published detail**. Never infer a residual group or
  sum separately rounded cells. Hatching marks coverage without numeric
  estimates when detail is partial or some values are undrawn; otherwise it
  marks a rounding gap. Neither hatch is an estimate.
- A Baptist row within Mainline is the mainline subset; the full family lives in
  the families lens. Appendix B names alone never enter the numeric view.
- Pew classified 36% of Protestants with nonspecific identities using race and/or
  born-again identification. “Mainline” is a survey classification, and some
  categories are networks or general identities; label rows accordingly.
- Attendance rows use adults in each named group, not denominations, and never
  inherit affiliation focus. Demographic views show affiliations **within** one
  selected population, never a religion's makeup, intersections or cross-tabs.

## Interaction and layout

- Pie drill-down for affiliations: the circle is the parent's national share.
  Graphiti puts category names inside wedges when they fit and uses callouts
  for smaller wedges where space allows. On compact charts, numbers that fit
  inside those wedges match the callouts below the pie. Every published category
  remains available in the source rows, where focus highlights its wedge if drawn.
  Graphiti animates between levels without remounting; its center arrow, Back,
  Reset, ancestor breadcrumbs and browser history navigate the hierarchy.
  The current level appears once as the heading. Activating a slice or callout
  focuses the heading without scrolling to it and keeps the plot in place within
  the pane's scroll range. A leaf retains the parent pie
  and highlights the selected slice; thresholds and unavailable values never
  acquire a slice, even in a direct leaf link. Activating the selected leaf
  again keeps it selected. Escape dismisses a leaf and keeps
  the focused pie control visible, scrolling only as far as needed.
  Attendance and demographics use fixed 0–100% bars with an independent
  zoom/pan viewport.
- State lives in the URL (`view`, `group`, `dimension`, `population`, `format`);
  invalid or duplicate parameters fall back visibly. **List** shows the same
  values and sources without the chart.
- Generated static content provides every value, locator and caveat without
  JavaScript. Use native controls, visible focus, shared compact control targets, no hover-only
  content, and keep the route usable at 320px, short landscape and 200% zoom.
  Reduced motion removes animation.
- Emulated layouts and DOM keyboard checks are not real screen-reader testing;
  that manual check remains a release limitation until performed.

## Citation and attribution

Every chart, drill-down, list and fallback keeps a compact visible Pew credit,
direct source link and notice, plus the measure and denominator. Thresholds and
partial coverage stay beside affected estimates. The interactive view groups
source rows by citation in one **Estimate notes** disclosure near the chart, along with
the published denominator, known total, fielding, methods and disclaimers. The no-JavaScript view links to shared
source locators. Each figure resolves to its source row, and a derived value
keeps its inputs, formula and rounding.

## Non-goals and deferred measures

- **Christian nationalism (PRRI).** Figure 6 of PRRI's
  [2025 Atlas report](https://prri.org/wp-content/uploads/2026/02/PRRI-Feb-2026-CN-in-50-states.pdf)
  uses different group definitions and needs its own selector and confirmed
  reuse permission; link only until then.
- **Baptism.** No comparable national survey measure exists. A future
  **Official teachings** view may cite each body's documents, but doctrine or
  rite counts cannot show what adherents believe or did.
- **Congregations and adherents (2020 U.S. Religion Census).** A separate
  institutional metric with its own crosswalk; ASARB reserves redistribution, so
  obtain written permission before publishing rows and link to the
  [workbook](https://www.usreligioncensus.org/interactive-tables) until then.
- No microdata, intersectional filters, joins to historical lineage or network
  requests at build or view time.
