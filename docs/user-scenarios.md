# User scenarios

Observable acceptance for Main Branch. Review the generated site (`npm run ci`,
then `npm run serve` at `http://127.0.0.1:8080/`), not source files with an old
data bundle. The automated suites live under `app/scripts/`,
`app/westminster/` and `app/us-denominations/`; see `package.json` for their commands.

Check desktop (1100px and wider uses the split view), 320px portrait, a phone
width and short landscape, plus both a fresh and a saved theme preference.
Emulation is not physical-device or real screen-reader certification; test a real
touch device and Safari before claiming either.

## Scenarios

| ID | Steps | Expected result |
| --- | --- | --- |
| HOME-01 | Open `/`; activate Church History tile; return using Main Branch brand link; activate Westminster tile. | Home is an inventory, not the explorer. Links reach `/church-history/` and `/wcf/`, with no missing assets or console errors. |
| HOME-02 | At 320px, scroll the home page and tab through controls. | Tiles stack; no page-wide horizontal overflow; full tile is a meaningful link; Settings and Appearance are reachable by keyboard, and Escape returns focus to the site menu button. |
| FIRE-01 | Activate Word Made Fire from home by keyboard; combine a current song's book, passage and style, enter an unmatched query, reset; toggle Details by keyboard/touch. | Combined filters match catalog metadata; empty/reset state and player identity are preserved. |
| FIRE-02 | Play/pause, seek, adjust volume, filter out the current song, resize/collapse the dock, navigate ordered/shuffled queues; fail media and Retry. | No autoplay/eager download/iframe. Filtering and collapsing preserve the shared audio; selecting a song reuses it. Failures reveal recovery controls and source links. |
| FIRE-03 | Play audio; background and reactivate a real tab; enable reduced motion; disable JS/WebGL. | Canvas draws while playing, freezes when hidden and resumes; reduced motion and unavailable graphics retain static fallbacks without stopping audio. |
| CHINA-01 | Follow The global church from home, then China; filter Protestant episodes to 1900-1940; select a cluster by keyboard in both orientations; open a member's sources and return. Repeat at 320px portrait and 844px short landscape. | Separate dataset; display lanes never claim lineage. Every cluster member is reachable. Filters, visible dates and zoom survive details; source locators and critical caveats are accessible. |
| GLOBAL-01 | Follow The global church, then China, Cambodia or Thailand by keyboard. Repeat in portrait, short landscape and desktop. | Registry-generated chooser lists available routes only; home copy names them; China bookmarks remain valid; country records are not loaded into denomination data. |
| CAMBODIA-01 | Use both orientations, zoom, select a cluster/member, expand source evidence and return. Filter Protestant episodes 1900-2000. Reload Salas and da Cruz fragments; search Nai. Disable JS and block D3 separately. | Useful graph visible initially; no page overflow; filters/zoom and focus survive details. Historical uncertainty remains explicit. Every selected record has source links and locators without JS. |
| THAILAND-01 | Follow Thailand; use both orientations, a 1860-1900 range, keyboard details/evidence and return. Zoom and resize; open the toleration-edict fragment, search Kom Tip, and try invalid years. Disable JS and block D3 separately. | Useful initial graph, visible focus and retained selected range; accessible caveats/source locators. Event and testimony dates remain distinct. Every selected record works without JS. |
| CHINA-02 | Open `/china-history/#alopen-arrival-report`, the True Jesus seminary record, Orthodox autonomy and either unplaced gap. Search a title; use Text view and an invalid date-range link. Disable JS or block D3. | Event dates remain distinct from later testimony; provisional dates and unplaced gaps are explicit. Invalid bounds show an error. All selected records and citations remain accessible without dragging, color or JavaScript. |
| GRAPH-01 | In Church History, select Presbyterian from All branches. | Opens detailed timeline, skipping historical-group level. The date range and nodes reflect the Presbyterian records. |
| GRAPH-04 | With All branches and Compact lineage selected, pinch out/in repeatedly, drag with one finger, add/remove a finger, cancel, then tap a branch. On desktop use Ctrl+wheel and drag the background; focus the graph and use +/−/0 or arrow keys. | Graph geometry scales around the finger midpoint between 0.5× and 4×; page scale remains fixed. Drag pans; taps drill in. Browser pinch remains available outside the graph. |
| GRAPH-02 | Select Compact lineage and inspect PCUSA (1789), PCUS, OPC, PCA and the PC(USA) merger. | Splits diverge into different lanes; mergers converge. Chronological compact spacing does not claim proportional elapsed time. Nodes do not overlap. |
| GRAPH-03 | Zoom out to historical groups, then in. | Group titles convey shared history; individual records return. A group is not represented as a new denomination. |
| TIME-01 | In Vertical, wheel inward/outward, then drag/pan. | Visible year span narrows/widens, nearby records separate/collapse, dates stay proportional. Same-date entries may remain grouped and can be opened individually. |
| TIME-02 | Toggle Horizontal; zoom in; side-scroll with trackpad, scrollbar or Shift+wheel; zoom out/reset. | Time runs left to right. The full selected period fits initially, even on narrow screens; zoom in to pan through a wider scene. Zoom anchors the date rather than jumping to the beginning; named groups collapse without count-only labels. Tradition labels and dates remain available during scrolling. |
| TIME-03 | Toggle orientation repeatedly at 320px, 390px, short landscape and desktop; resize a zoomed horizontal China timeline; edit date range; enter an invalid range, then correct it. | Toggle and resize preserve the visible period; inputs reflect it while not being edited. Invalid/empty range produces an inline error; a valid range applies and clears the error. |
| SEARCH-01 | On mobile, open the magnifying-glass Search button. Search `PCA`, open the result, then reopen search and search `OPC`. | Search works outside the current branch; selected body's date is brought into view and its profile opens. No obsolete profile remains from an unrelated branch. |
| PROFILE-01 | Open PCA, PCUS, a historical movement, and an origin node. | Heading shows a supported lifespan (PCA 1973–present; PCUS 1861–1983). Unknown endings are not invented. Milestones precede Key people. Beliefs, formation/continuation, contextual biographies, documents and reading links are substantive. |
| PROFILE-02 | Open PCUS and use its successor navigation; inspect a merger connection. | Goes to the supported successor(s); a split-off is not falsely treated as the ending of an active parent. Connection details explain parties and evidence. |
| MOBILE-01 | Select a branch on a phone; zoom using +/−; use Earlier/Later; switch to Horizontal and swipe sideways. | Controls fit, touch targets are usable, date range changes, graph scroll is contained; the page does not spill horizontally. |
| MOBILE-02 | Search PCA; read profile sheet; Back to graph; reopen. Resize to desktop with the sheet open, then back. | Sheet fits width and scrolls internally; close/Escape works and focus returns; desktop restores the same detail panel in the split view. |
| MOBILE-03 | In Vertical and Horizontal, in Presbyterian and All branches, spread two fingers inside the timeline, pinch inward, then drag with one finger and tap a node. Also add/remove a finger mid-drag and cancel a touch. | Pinch narrows/widens proportional time around the fingers; nearby dates separate/collapse into meaningful groups. Page scale stays fixed and browser pinch works outside the graph. Drag pans; pinch never opens a profile; taps and controls still work. |
| MOBILE-04 | Open Filters in the Church History header. Change branch, view, orientation or date, then dismiss with the toggle or Escape. | Search, Filters, Details and the site menu share one header row at 320px with 40px icon targets. Filters open over the graph. Escape returns focus to Filters. Both mobile orientations show the graph, zoom and Earlier/Later controls in the first viewport; the controls join the header in short landscape. |
| MOBILE-05 | On mobile, open Search; type a query; close with the visible X (Close search), Escape or the search button; reopen and select a suggestion or press Enter. Resize to desktop and back. | Search starts collapsed on mobile and desktop. Opening focuses the input without resizing the graph. The query survives closing, selection and resizing. Close search and Escape return focus to the toggle. Selecting a result closes search and opens details. The input stays 16px to avoid iOS focus zoom. |
| DESKTOP-01 | At 1100/1280/1440px, resize the divider with mouse and keyboard; maximize/restore browser. | Split view remains; graph recomputes layout and retains useful date context; width is announced; no fixed emulated viewport leaves a blank right strip. |
| THEME-01 | Open Site menu → Settings → Appearance, apply each palette, reload, visit Church History and all three Westminster readers, then reset. | Semantic colors change consistently, selected preference persists locally, reader/explorer inherit it, reset restores Parchment. Main Branch logo keeps its fixed brand colors. |
| WCF-01 | Open chapter 23, section 23.3; reload; use Next and browser Back; open chapter 33 directly. | Correct chapter/section appears, URL is stable, keyboard focus follows chapter navigation, all 33 chapters and 172 sections are present. |
| WCF-02 | Disable JavaScript and open a section URL; read the edition/source note. | Entire primary text remains readable; source and edition are explicit. No modern adopted standard is silently substituted for the hosted historical edition. |
| STUDY-01 | Open and close the optional study notes for each chapter. | Text remains the default experience; commentary is labeled, edition/jurisdiction and disagreements are attributed, claim links work. |
| BUILD-01 | Run `npm run test:guards`. | Broken graph/citation references, missing assets or development files in a release fail; a valid fixture passes. Canonical source data is untouched. |
| RELEASE-01 | Push a topic branch and open a PR; inspect the required check. | CI runs on GitHub, PR does not deploy; failures block merge. Trusted passing PRs can merge automatically, but branch rules are never bypassed. |
| RELEASE-02 | After merge, inspect main's build and deployment; visit production routes. | Only the tested artifact deploys. A failed new build leaves the last successful site in place. DNS/certificate status is checked separately from repository settings. |

## Limits

Syntax, referential integrity, image loading and HTTP success do not prove that
history is complete, licensing is correct, or every claim is supported. Named
historical claims, successor/causation links and contrast need manual source and
visual review. A local pass does not supersede a failing GitHub run.

When adding or changing a feature, add or update its scenario here.
