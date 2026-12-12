# Prayer Globe: worked research audit

Applied the [research audit skill](../.agents/skills/prayer-globe-research-audit/SKILL.md)
on 2026-12-12 against `afdccce7af32409e768865a5b51fd41baa43f7e7` and rechecked
the edits below. The writer inspected the existing briefings before opening
sources; this is a direct source verification, not a blind audit or an
independent sign-off on the PR.

The sample uses public aggregate records in
[`usa-mex.json`](../app/prayer-globe/briefings/usa-mex.json): one country
(`united-states`), one city with a metro survey (`new-york`) and one city with
an administrative-area census (`mexico-city`). It deliberately includes a
dated development, original survey and census statistics, and a calculation
of a previously derived value and an unavailable measure. The manifest is
below; unlisted fields, Mexico's national briefing and the rest of the roster
were not reviewed.
No profile review dates were advanced. The dates below limit what the sources
establish; retrieval is not an update to those reference periods.

| Priority and record (mode) | Disposition and evidence | Result or next evidence needed |
| --- | --- | --- |
| Major: `united-states` context; `us-church-1` (shared / prayer respectively) | Corrected and rechecked. Pew Research Center's [RLS About page](https://www.pewresearch.org/religious-landscape-study/about/) (`us-pew-rls-about`), "Why conduct the RLS?" and "How did you conduct the 2023-24 RLS?"; [Executive summary](https://www.pewresearch.org/religion/2025/02/26/religious-landscape-study-executive-summary/) (`us-pew-rls-exec`), opening and bullets on affiliation and younger adults. Released 2025-02-26; fieldwork 2023-07-17 through 2024-03-04. | Changed institutional growth/shrinkage to changes in shares of U.S. adults; attributed the stability finding since 2019 to the study and other Pew polling, not the cross-sectional survey alone. Bounded the upbringing observation to the comparison between younger and older adults. The prayer focus is editorial, not a measured outcome. |
| `us-christian`, `us-evangelical` headline values; `us-born-again` (prayer) | Verified values against the Pew Executive summary's 62% Christian and 23% evangelical Protestant bullets and Gallup's [The Thorny Challenge of Defining Evangelicals](https://news.gallup.com/opinion/polling-matters/507062/thorny-challenge-defining-evangelicals.aspx) (`us-gallup-defining-evangelicals`), 2023-06-09, paragraph beginning "New Gallup research conducted in April". | Gallup's April 2023 panel found 27% born again and 12% evangelical on separate self-identification questions among U.S. adults. Neither is Pew's evangelical Protestant tradition, nor the result of Gallup's combined question. No headcounts, trend or synthetic estimate inferred. |
| `us-current-1` date and attributed concerns (shared) | Verified at the level of attributed reporting. OSV News via The Catholic Sun, [Bishops: Ministry to ICE detainees, risks of assisted suicide laws among US religious liberty concerns](https://www.catholicsun.org/2026/11/19/bishops-ministry-to-ice-detainees-risks-of-assisted-suicide-laws-among-us-religious-liberty-concerns/) (`us-osv-bishops-religious-liberty-2026`), 2026-11-19, opening paragraph and the two lawsuit sections. | Assembly ended on November 19; that event date was 23 days before this audit. This checks what bishops told OSV and its reporting as of November 19, not whether any lawsuit's status later changed or an allegation was proven. A legal update needs current docket evidence. |
| Major: `new-york` context and `nyc-church-1` title (shared / prayer respectively); `nyc-catholic`, `nyc-evangelical` values (prayer) | Corrected and rechecked. Pew's [New York City metro profile](https://www.pewresearch.org/religious-landscape-study/metro-area/new-york-city-ny/) (`nyc-pew-rls-metro`), "Religious composition", 2023-24, Christian and other-religion rows; [Methodology](https://www.pewresearch.org/religion/2025/02/26/religious-landscape-study-methodology/), opening geography paragraph. The [Coalition for the Homeless city briefing](https://www.coalitionforthehomeless.org/basic-facts-about-homelessness-new-york-city/) (`nyc-cfth-basic-facts`), "The Basic Facts", October shelter-count bullet, updated December 2026, reports 96,773. | Removed the unsupported worldwide ranking and the misleading majority language. Catholics were the largest Christian group at 32%; evangelical Protestant was 8%. These are metro adults, not New York City residents or the UN urban area. The shelter count describes New York City and is rounded, not a religious-survey denominator. |
| Major: `cdmx-christian`; also `cdmx-catholic`, `cdmx-protestant`, `cdmx-evangelical` (prayer) | Corrected and rechecked the Christian total; verified the components, and the standalone evangelical figure is unavailable in the inspected bulletin. INEGI [press release 98/21](https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2021/EstSociodemo/ResultCenso2020_CdMx.pdf#page=4) (`cdmx-inegi-censo2020-cdmx`), 2021-01-29, p. 4, "Religión". | 75.9% Catholic + 7.3% `protestante o evangélico` = 83.2% for those two categories, not a complete Christian total. Both components are rounded and use the same census (2020), population (age 5+) and geography (Ciudad de México federal entity, not the metro or UN city footprint). Withheld the partial sum from the Christian headline; both components remain. Before adding a total or standalone evangelical figure, find a matched-geography table or survey that establishes the relevant category. |

**Limits and publication safety.** The RLS summary and interactive pages are
one evidence family. In the New York context, "largest Christian group" is
limited to the reported affiliation categories; the sampling margin is not
a guarantee about every comparison. The Manhattan thesis estimate and the
remaining `nyc-church-1` body claims were not independently verified in this
pass. The Coalition's figure was checked against its published synthesis,
not recalculated from the municipal monthly shelter data. Reusing any source
table, image or excerpt would require a separate rights review; no such
material was imported. The [Pew terms](https://www.pewresearch.org/about/terms-and-conditions/)
require credit and prohibit principal-part reproduction without permission
or implying endorsement; the corrections summarize aggregate facts, retain
Pew credit and source links, and make no endorsement claim. The changes
include no personal identities, private records or locations of vulnerable
people. Full source detail stays in the linked notes; mode and geography
remain visible where needed.
