# U.S. denominations data contract

The standalone `/us-denominations/` route uses Pew Research Center's 2023-24
Religious Landscape Study (RLS), published February 26, 2025. Estimates measure
**adult self-identification**, not membership rolls, children or historical
lineage. [`sources.json`](../../history/us-denominations/sources.json) records provenance and reuse decisions.
The [route specification](../../docs/us-denominations-spec.md) owns intent, data
caveats and non-goals.

The pie keeps the route controls in view and scrolls the comparison pane, not
the document. Toolbar **Info** opens the shared study methodology and reuse
notes; chart-level source markers and **Estimate notes** still describe the
selected estimate or group.

## Offline route commands

From the repository root, use the checked-in data to generate the route's
`index.html` and `public-data.js`, validate the inputs, or print their source
ledgers. These commands do not fetch dependencies or source data:

```text
node app/us-denominations/build.cjs
node app/us-denominations/data.cjs
node app/us-denominations/data.cjs --ledger
node app/us-denominations/demographics.cjs --ledger
```

This route-only build does not assemble `dist/` or publish the Graphiti assets.
For `npm run test:us-denominations`, first follow [Run and test](../../README.md#run-and-test)
to prepare Playwright and Chromium, run `npm run build` for the whole Pages site
and API data, and run `npm run build:server` for the test harness. Cold setup
can require network access; the full build itself unpacks Graphiti from the
checked-in archive, with no Graphiti fetch or cache required.

Ledgers resolve every cell's source title, panel/column/row
or complete interactive path and each lens's subset mapping from the inputs,
not a second copy of the values.

## Inputs

Curated inputs in `history/us-denominations/` are `sources.json` (provenance,
revisions, locators, reuse and precedence decisions), `affiliation.json`,
`attendance.json`, `demographics.json` and `hierarchies.json` (two lenses over
shared records; `coverage: selected` means **Published detail**).
[`data.cjs`](data.cjs) and
[`demographics.cjs`](demographics.cjs) validate them and expose the build-time
helpers; read them for the API.

## Source reconciliation

**Independent review passed November 22, 2026**, covering revision
`c9613120af2dd5aecc5c6d17b658fa47fbdf0ff5`, report/topline hashes, every selected
cell/path/qualifier, denominator, classification, precedence and reuse boundary;
no selected values changed. See `review` and decision `reviewStatus` in
`history/us-denominations/sources.json`. Offline checks are not independent source verification.
Changed or expanded selections require renewed review.

1. Verify the [report](https://www.pewresearch.org/wp-content/uploads/sites/20/2025/02/PR_2025.02.26_religious-landscape-study_report.pdf)
   hash. Read **Among all U.S. adults > 2023-24** on printed pp. 85-87
   (PDF pp. 86-88). Cross-check family totals on p. 25 and denominations on
   p. 30. Four additional thresholds, including Progressive National Baptist
   Convention, come from p. 30; retain `<0.3%`.
2. Select **2023-24** (`data-independent-var=2024`) in the
   [national interactive](https://www.pewresearch.org/religious-landscape-study/region/united-states/).
   Follow each complete `source.path`, retaining strings, precision and
   family/tradition qualifiers. Broad 62%, 7%, 29% and separately published 1%
   nonresponse are not a synthetic partition. Cross-check chapter 1.
3. Check [Appendix B](https://www.pewresearch.org/religion/2025/02/26/appendix-b-classification-of-protestant-denominations/):
   ABCUSA/PC(USA) are mainline, SBC/PCA evangelical; the three named National
   Baptist conventions are historically Black. Independent Baptist estimates
   are tradition-specific; Churches of Christ is a network/identity grouping.
   Pew classified 36% of Protestants with nonspecific identities using race
   and/or born-again identification. Nonspecific and nondenominational remain separate.
4. Review `tradition-precision`: selected report values 23.1%, 11.5%, 5.4%
   differ from interactive strings 23%, 11%, 5% for the same scope.
   **11.5 does not ordinarily round to 11.** Do not invent a microdata
   explanation; omit unresolved estimates rather than alter qualifiers.
5. Check [chapter 8](https://www.pewresearch.org/religion/2025/02/26/religious-attendance-and-congregational-involvement/#attending-religious-services-in-person),
   image 08-04 (199166), printed p. 165/PDF p. 166, **NET Monthly or more often**;
   topline p. 23, `ATTENDPERRLS` (`red`), excludes weddings/funerals. Overall
   NET is 33%; use Black Protestant NET 46%, not rounded 33% + 12%.
6. Record reviewed revision, scope, decisions and corrections in `history/us-denominations/sources.json`;
   rerun offline checks.

## Demographic selection and review

Use three directly published affiliations (Christian, Other religions,
Religiously unaffiliated), not sums/residuals, within twelve populations.
Nonresponse remains in denominators. No intersectional filters, denomination
cross-tabs, national substitutes or reverse-denominator composition tables.

| Dimension | Source columns |
| --- | --- |
| Age | Interactive 2023-24 top-level `traditionHeading`/`traditionPercentage`: 18-29, 30-49, 50-64, 65+; not child sums or birth-cohort labels. |
| Gender | Men/women, report printed p. 98/PDF p. 99, table 01-018 (198916). |
| Race/ethnicity | White/Black/Asian/Hispanic, p. 95/PDF p. 96, 01-015 (198913). |
| Education | College graduates/less than a college degree, p. 97/PDF p. 98, 01-017 (198915). |

White/Black/Asian mean non-Hispanic single-race; Asian covers English speakers;
Hispanics may be any race. GENDER is self-description (questionnaire p. 82;
Appendix A p. 348/PDF p. 349), not sex at birth or an exhaustive binary.
Age uses YOBMOD and education EDUC_ACS, questionnaire p. 74.

**Independent demographic reconciliation passed November 22, 2026** at
`606dff5b766d74d5c8af8e75898296c5e4142e9b`: 36 cells, twelve nonresponse notes,
four age margins, denominators, definitions and limited-excerpt reuse; no numeric
corrections. Instrument-locator clarifications were approved without repeat review.
`demographics.json` pins report/instrument/snapshot hashes; changed dynamic HTML
requires cell/wave/note reconciliation, not assumed snapshot identity.
Future expansions stay draft pending independent reconciliation of the complete
ledger and recorded revision/scope; passing CI is not source review. The trusted-PR
workflow can merge non-draft PRs.

## Reuse and publication boundaries

[Pew Terms](https://www.pewresearch.org/about/terms-and-conditions/), effective
May 25, 2018, checked November 22, 2026: section 1 grants limited attributed
use; sections 2/3 cover citation/prohibitions, section 13 datasets.
This original excerpt retains one national wave's selected affiliation cells,
twelve attendance NETs and 36 demographic cells, not a principal-part mirror.
It omits prior waves, detailed demographic denomination cross-tabs, most
interactive details and report prose from the 393-page report/multi-wave database.
No written permission or Pew endorsement is claimed; expansion needs renewed review.
No downloaded PDFs, artwork, snapshots or microdata are committed/published;
the public-use dataset omits detailed identity variables and was not used.
Preserve Pew credit, direct sources, dates, fielding, denominators, qualifiers,
coverage, classification/methods/instrument links, **© 2026 Pew Research Center**
and `reuse[].disclaimer`. Respondent data requires reassessing section 13.

`site.config.json` allows five exact public files, never recursive directory
publication. `public-data.js` intentionally projects `schemaVersion: 1`, keyed
records, two ranked lenses, locators, separate tradition strings and reuse context;
attendance and demographics have independent explicit projections.
Public records keep only `source.contextId`, the precise `row`, and an optional
interactive `path`. `sourceContexts` stores each distinct locator, column and
caveat once and references canonical metadata in `sources` by `sourceId`.
`view.sourceFor(data, record)` resolves citations for both static and browser
rendering; unknown references throw rather than silently omit provenance.
Each estimate ends with a numbered marker. In the interactive view it opens
the matching source in Estimate notes; the no-JavaScript view links to shared numbered
entries with the published row locators.
Build-time inputs, expanded presentations and demographic ledgers are unchanged.
Inputs, hashes, review tooling and CommonJS loaders remain internal.
Generated HTML is capped at 120,000 UTF-8 bytes; route tests check every fallback
row's locator/shared-note links, payload shape and complete published directory.

Never sum rounded children, infer Appendix-B estimates, manufacture an all-family
Independent Baptist total, assign attendance to denominations or join contemporary
estimates to historical lineage. PRRI/USRC remain excluded pending separate scope
and reuse decisions. Home discovery uses the existing builder/config; timeline
files and state remain unchanged.
