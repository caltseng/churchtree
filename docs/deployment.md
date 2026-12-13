# Deployment and repository policy

## Architecture

GitHub Pages is the existing origin for `main-branch.com`. The Go service
publishes to an immutable HTTPS revision URL on the existing production Cloud
Run service. On that origin the documents, site-owned assets and versioned API
come from the same tested build. It does not proxy requests back to Pages.
PRs run checks without deploying.
See [`.github/workflows/site.yml`](../.github/workflows/site.yml) and
[`plans/progressive-content-delivery.md`](../plans/progressive-content-delivery.md).

The workflow stages the Dockerfile, Go inputs, public site, API release, reader
documents and the Prayer Globe JSON data, but not the Globe document or route assets. It hashes the
same-origin tree **before** adding Pages-only links, configuration and metadata.
The tag is `r-` plus the first 20
hex characters of a SHA-256 over staged paths and bytes; static content changes
now select a new Go revision even when the API release ID has not changed. The
workflow reuses an existing exact tag or creates a new revision with
`--no-traffic`. After checking the API, CORS, Globe data and the site
routes and assets on that revision, the workflow reports the verified revision
URL in its run summary.
The production hostname without the tag is **not** advanced by this workflow.

Pages retains its own artifact and fetches the matching tagged API. The API
accepts cross-origin calls from `https://main-branch.com` and
`https://www.main-branch.com` without changing the existing CORS policy. Pages
reader shells link to the Go reader when JavaScript is unavailable. The Go
readers serve their text and chapter/question links directly even with JavaScript
disabled. Pages serves the full Globe front end and requests its data from the
matching Go release; there is no intermediate page or navigation to Go.
See [Prayer Globe data delivery](prayer-globe.md#data-delivery). The release host remains excluded from search
indexing; existing canonical URLs are unchanged. Static files are served with
revalidation, MIME sniffing disabled and no directory listings.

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
the site HTTP probes used for Cloud Run, exercise no-JavaScript reader navigation
and verify the Globe's one-click Pages navigation and cross-origin data request.
The deployment workflow also checks the published Globe route and tagged configuration.
For an authorized published release, use
`node app/scripts/smoke-go-site.cjs <revision-url> <api-release-id>` to rerun the
network probes. They require direct responses on the Go URL, not redirects to
the existing site.

### Public route and resource inventory

The inventory comes from the actual published build, not only the homepage
tiles. Public files are generated or copied by `site.config.json` and the
standalone registry; the Go image does not copy repository source or research.

| Routes | Content served by Go |
| --- | --- |
| `/`, `/westminster-standards/`, `/global-church/` | Landing pages, navigation, branded assets and country outlines |
| `/church-history/`, `/us-denominations/` | Explorer pages and data, styles and scripts; versioned Church History profiles, citations, edge details and search |
| `/china-history/`, `/cambodia-history/`, `/thailand-history/` | Country narratives, source credits, timeline data and the existing text fallbacks |
| `/wcf/`, `/wsc/`, `/wlc/` | Confession and catechism text, source notes, proof downloads and chapter/question navigation |
| `/westminster/` | Existing in-site alias for the Confession |
| `/api/v1/<release>/prayer-globe` | Structured geometry, place roster, briefings and source data for the Globe front end on Pages |
| `/word-made-fire/` | Catalog, controls, local artwork, media links and playback metadata |
| `/pink/`, `/pink/explore.html`, `/missions/` | Unlisted standalone documents, their runtime files and photo/source credits |
| `/assets/`, `/shared/` and route-local asset files | Public images, CSS, JS and data; no directory listings |

Exceptions: Word Made Fire MP3/MP4 objects and their bucket-hosted media
derivatives remain direct Google Cloud Storage requests, preserving byte-range
streaming and independent media versioning. The existing external D3 and
Babylon.js runtimes, off-site citations, and Suno and standalone third-party
destinations also stay on their original hosts. These are not Pages-served
site text or assets. Moving media to Go or self-hosting external runtimes would
require an explicit owner decision on egress, caching, updates and licensing.
Pages publishing metadata such as `CNAME` and `.nojekyll` is not served by Go.

## Live GitHub policy

The active ruleset is [Protect main with passing site checks](https://github.com/caltseng/churchtree/rules/27265401).
Its checked-in template is `.github/rulesets/main.json`:

- Require a PR to main and the `Build and test` status check.
- Require the branch to be up to date and review conversations resolved.
- Block force pushes and branch deletion; no bypass actors.
- Zero mandatory approving reviewers for the current solo workflow. Passing CI
  and the branch rules remain mandatory; do not conflate this with a human review.

A JSON file alone does not enforce rules. Verify the GitHub ruleset's active state.
`.github/workflows/auto-merge.yml` does not merge a PR when it is published or when
checks finish. After the latest `Site checks and deployment` run succeeds for the
current PR head, the trusted PR author can comment `/merge` to request a merge. The
normal merge API still enforces active branch rules: required checks must pass and
review conversations must be resolved; the current ruleset requires no approving
reviewers. The workflow rechecks the exact head, does not check out PR code, and
dispatches the main workflow after a successful merge. Set repository variable
`MAIN_BRANCH_AUTOMERGE=false` to disable merge requests.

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

## Known issue: FortiGuard blocks

Some FortiGate networks block the site as a **Newly Registered Domain**. This is a
network category policy, not a repository fault; the owner can request a FortiGuard
rating review or an administrator exception. See [#46](https://github.com/caltseng/churchtree/issues/46).

## Recovering from a bad release

Use the preceding verified full-site revision URL or the unchanged Pages
entry while investigating a bad tagged release. Retain the matching revisions
for supported Go and Pages rollbacks, and never retarget a tag. A failed
Cloud Run smoke blocks Pages publication; it does not delete the failed tag or
send stable-service traffic to it. The previous Pages build remains active.
To restore a deployed Pages artifact, redeploy it only while its matching tag
still exists; otherwise revert through a checked PR and release the matching
pair. Do not force-push main or disable checks. Add a regression scenario for a
reproducible content or behavior failure.
