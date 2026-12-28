# Deployment and repository policy

## Architecture

GitHub Pages is the only website origin, `https://main-branch.com/`. It serves
every site document, reader and first-party frontend asset. The Go content API
publishes to an immutable HTTPS revision URL on the existing production Cloud
Run service. It serves versioned JSON, not pages, HTML readers, assets or
redirects to Pages. PRs run checks without deploying.
See [`.github/workflows/site.yml`](../.github/workflows/site.yml) and
[`plans/progressive-content-delivery.md`](../plans/progressive-content-delivery.md).

The workflow stages only the Dockerfile, Go inputs, versioned Church History
release and Prayer Globe JSON data. The tag is `r-` plus the first 20 hex
characters of a SHA-256 over staged paths and bytes. Pages-only changes can
reuse a matching Go revision. The
workflow reuses an existing exact tag or creates a new revision with
`--no-traffic`. After checking the API, CORS and the absence of public site
routes on that revision, the workflow reports the verified revision
URL in its run summary.
The production hostname without the tag is **not** advanced by this workflow.

Pages pins the API release ID and the exact tagged HTTPS origin in its generated
configuration. The API allows browser origins `https://main-branch.com` and
`https://www.main-branch.com` and rejects other cross-origin requests.

Ordinary Pages documents, including Westminster text, citations and chapter or
question links, work without JavaScript and during API outages. Use the reader
contents links without JavaScript; older `?chapter=` and `?question=` bookmarks
are translated to same-site numbered pages with JavaScript and preserve their
fragments. Church History needs JavaScript for the graph and API-backed search
and details. During an API outage the shipped graph can still render if its
scripts load, but search and extended details cannot. The Prayer Globe shows a
no-JavaScript notice or a retry on data failure; its data is not mirrored in
Pages. No fallback sends readers or visitors to another website.
See [Prayer Globe data delivery](prayer-globe.md#data-delivery).

The billing-enabled project `main-branch-stage-fd4da059` has separate staging
and production services, build identities, runtime identities, image
repositories and build buckets. The immutable project ID retains its original
staging name. IAM, quotas and billing are shared at project level; these are not
separate security projects. Workload identity federation restricts production
deployment to the protected main workflow and environment. A manual workflow
dispatch on a non-main branch tests the staging service without publishing
Pages. Build-source and build-log buckets expire objects after 30 days.

Cloud Run, Cloud Build, image storage and network transfer can incur charges;
budget alerts do not cap them. Services scale to zero between requests.
The experimental Firebase Hosting sites are not used for production routing.
Do not change the existing DNS or Word Made Fire forward for this architecture.

`npm run build`, `npm run build:server` and `npm run test:backend` prepare and
check a local release. Set `CHURCHTREE_DEPLOY=true` for `npm run build` to stage
the Docker build context at `.tmp/backend-context`. Run
`node --test app/scripts/test-backend-context.cjs` to check the staged files, run
the API-only HTTP probes used for Cloud Run, exercise no-JavaScript reader navigation
and verify the Globe's one-click Pages navigation and cross-origin data request.
The deployment workflow also checks the published Globe route and tagged configuration.
For an authorized published release, use
`node app/scripts/smoke-go-site.cjs <revision-url> <api-release-id> https://main-branch.com https://www.main-branch.com`
to rerun the network probes for both production origins. They require direct
responses on the Go URL, not redirects to the existing site. The Globe probe
checks CORS and schema 2, and stops reading if the raw gzip GET body exceeds
400,000 encoded bytes, regardless of `Content-Length`.

### Public route and resource inventory

| Origin | Content |
| --- | --- |
| Pages (`https://main-branch.com`) | Home and collections, Church History, Prayer Globe, country histories, Westminster readers, Word Made Fire, standalone pages, and site-owned styles, scripts and images |
| Tagged Go revision | `/api/v1/<release>/nodes/<id>`, `/edges/<id>`, `/search` and `/prayer-globe`: structured records, cited historical text, search results and Globe data |

Exceptions: Word Made Fire MP3/MP4 objects and their bucket-hosted media
derivatives remain direct Google Cloud Storage requests, preserving byte-range
streaming and independent media versioning. The existing external
Babylon.js runtime, off-site citations, and Suno and standalone third-party
destinations also stay on their original hosts. These are not Pages-served
site text or assets. Moving media to Go or self-hosting external runtimes would
require an explicit owner decision on egress, caching, updates and licensing.
Pages publishing metadata such as `CNAME` and `.nojekyll` is not served by Go.

## Live GitHub policy

The active ruleset is [Protect main with passing site checks](https://github.com/caltseng/churchtree/rules/27265401).
Its checked-in template is `.github/rulesets/main.json`:

- Require a PR to main and the `Build and test` status check, which passes only
  after the site test suite and both clean builds pass.
- Require the branch to be up to date and review conversations resolved.
- Block force pushes and branch deletion; no bypass actors.
- Zero mandatory approving reviewers for the current solo workflow. Passing CI
  and the branch rules remain mandatory; do not conflate this with a human review.

A JSON file alone does not enforce rules. Verify the GitHub ruleset's active state.
For a trusted same-repository PR, the author can open **Files changed**, choose
**Review changes**, enter `/merge`, select **Comment**, and submit the review.
A Conversation comment does not authorize a merge. GitHub binds the review to a
commit, so a new head needs a new review. A request submitted during CI is
retried automatically when `Site checks and deployment` succeeds.

The merge API still enforces active branch rules: required checks must pass and
review conversations must be resolved. The workflow merges only the requested
head, does not check out PR code, and dispatches the main workflow after merging.
It separately dispatches [advisory browser checks](browser-quarantine.md) on the
merge commit; the deployment does not wait for them.
Set repository variable `MAIN_BRANCH_AUTOMERGE=false` to disable merge requests.

## Contributor/release sequence

Follow the PR workflow in [AGENTS.md](../AGENTS.md): run `npm run ci` locally, fix
required-check failures instead of weakening protections, and report commit, PR,
merge and Pages deployment state separately.

Production content is generated from canonical JSON and page sources. Editing
`dist/` has no lasting effect and it must not be committed. `site.config.json`
defines the domain, landing inventory and allowed public directories and files.

## Domain and DNS

Publishing a tagged revision exposes it on Cloud Run without changing site
traffic or domain settings. Merging this repository's release workflow to main
normally triggers both Cloud Run and Pages publication; do not merge to trigger
publication without applicable release authorization. No DNS, TLS, forwarding,
primary-origin cutover or new spend is part of this migration.

Legacy URLs are not a launch dependency. If the owner later authorizes
compatibility, use an approved stable origin and a reviewed old-to-new route map
from the inventory above. Use temporary same-path redirects first and preserve
query strings. Fragments are not sent to servers: if exact former anchors need
translation, keep a small accessible handoff page on the old route with a
client-side mapping and a plain destination link. Verify HTTPS, media links
and rollback before changing DNS or the Word Made Fire forward.

Pages serves `main-branch.com` with HTTPS enforced; GoDaddy hosts DNS.
For setup or an authorized DNS repair, the website records are:

| Type | Name | Value |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | caltseng.github.io |

Replace conflicting parking/website records only; preserve unrelated mail and
verification records. Keep GoDaddy nameservers if GoDaddy manages the zone.
The CNAME value is a hostname, without a scheme or repository path.
The build writes `dist/CNAME` from the configured domain. It does not change DNS.

After propagation and Pages certificate provisioning, enable Enforce HTTPS and
verify root, church-history, Westminster, assets, section links and www redirection.

Official references: [GitHub custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site),
[Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages),
[GoDaddy DNS](https://www.godaddy.com/help/manage-dns-records-680).

### Subdomain forwarding

`wordmadefire.main-branch.com` is a GoDaddy subdomain forward, not a Pages site.
It is managed in GoDaddy under main-branch.com DNS > Forwarding > Subdomains:
Permanent (301) to `https://main-branch.com/word-made-fire/`. GoDaddy creates the
subdomain's A records and HTTPS certificate; no repository, `CNAME` or Pages setting
is involved. Only the root forwards.
Edit or remove it there; do not add a conflicting DNS record for `wordmadefire`.

`math.main-branch.com` is also managed under GoDaddy DNS > Forwarding > Subdomains.
It permanently redirects (301) to `https://main-branch.com/trainyobrain/`.
GoDaddy manages the subdomain records and HTTPS certificate. TrainYoBrain remains
an optional Pages page at `/trainyobrain/`, unlinked from the home page; see
[TrainYoBrain](#trainyobrain).
Edit or remove the `math` forward in GoDaddy, not in Pages or the root DNS records.

## TrainYoBrain

[caltseng/trainyobrain](https://github.com/caltseng/trainyobrain) owns the games'
source, game logic and play tests. Each passing push to its `main` publishes an
immutable GitHub release, `build-<commit>`, with `trainyobrain-<commit>.tar.gz` and
its SHA-256. This repository stays the only publisher of main-branch.com and serves
that build at `/trainyobrain/`, so the address, saved records and settings
(per-origin browser storage), `?game=` links and the `math` forward are unchanged.

The site workflow's **Choose and verify the TrainYoBrain build** step runs
[`app/trainyobrain/release.cjs`](../app/trainyobrain/release.cjs). It takes the newest
release and requires it to be immutable, its checksum file to match GitHub's asset
digest and the downloaded archive, and its page to have the expected shell. The site
build wraps it in the Main Branch header and writes
[`/trainyobrain/release.json`](https://main-branch.com/trainyobrain/release.json),
which records the deployed commit, release and checksum. Game guides and their
search indexing files stay on trainyobrain.com; guide links in the embedded lobby
point there.
`npm run test:trainyobrain` then checks that every game in the release's lobby starts
and can quit. If the release has direct game links, the check verifies they stay hidden
in the embed, cover the lobby catalog exactly once and open the matching games.
The check also covers Stats navigation, header layout, icons and share metadata.
Pass an origin to check the live site:
`node app/trainyobrain/test-browser.cjs https://main-branch.com`.

A missing, corrupt or unusable newest build never replaces the working page: the step
falls back to the build recorded in the live `release.json`, and the site deploys with
it. A newest build that fails verification, or fails the site checks (the workflow then
rebuilds with the deployed build), is recorded there as `rejected`; a download that fails
for network reasons is not, so the next run retries it. Only when neither build can be
verified does the site workflow fail, leaving the previous Pages deployment live.

New builds arrive automatically. Every five minutes the
[TrainYoBrain workflow](../.github/workflows/trainyobrain.yml) compares the newest release
with the live `release.json` and, if it differs and no site run is pending, dispatches the
site workflow on `main` with the built-in `GITHUB_TOKEN`. No secret, cross-repository
token or churchtree PR is involved. A merge in caltseng/trainyobrain normally goes live
within about 30 minutes, depending on GitHub's schedule delays. Any churchtree deployment
also picks up the newest build. A `rejected` build is not dispatched again, nor is one that
three site runs since its release have not deployed; the next churchtree deployment
retries it.

**Roll back:** set the repository variable `TRAINYOBRAIN_COMMIT` to the full commit of an
earlier `build-<commit>` release (`gh variable set TRAINYOBRAIN_COMMIT --body <commit>`)
and run the site workflow on `main` (`gh workflow run site.yml --ref main`). While the
variable is set, only that build is deployed, with no fallback, and automatic updates
pause. Delete the variable (`gh variable delete TRAINYOBRAIN_COMMIT`) to resume. To fix
forward instead, revert the change in caltseng/trainyobrain; its passing revert publishes
a new release that arrives automatically. Never change storage keys or saved record
formats in a rollback.

## Known issue: FortiGuard blocks

Some FortiGate networks block the site as a **Newly Registered Domain**. This is a
network category policy, not a repository fault; the owner can request a FortiGuard
rating review or an administrator exception. See [#46](https://github.com/caltseng/churchtree/issues/46).

## Recovering from a bad release

Keep visitors on Pages while investigating a bad tagged release. Retain
previously published revisions for authorized rollback, including historical
full-site tags; they are not current website origins. Never retarget a tag.
A failed
Cloud Run smoke blocks Pages publication; it does not delete the failed tag or
send stable-service traffic to it. The previous Pages build remains active.
To restore a deployed Pages artifact, redeploy it only while its matching tag
still exists; otherwise revert through a checked PR and release the matching
pair. Do not force-push main or disable checks. Add a regression scenario for a
reproducible content or behavior failure.
