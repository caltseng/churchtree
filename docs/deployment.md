# Deployment and repository policy

## Architecture

GitHub Pages hosts the frontend at `main-branch.com`; Google Cloud Run serves
individual profiles, citations, search results, Westminster readings and the
Prayer Globe document and data. Pages links to the matching Go-hosted Globe
release without carrying its briefings. See [Prayer Globe data delivery](prayer-globe.md#data-delivery)
for direct no-JavaScript links and the future legacy-routing approach.
GitHub Actions is the Pages publishing source. PRs run checks without deploying.
See [`.github/workflows/site.yml`](../.github/workflows/site.yml) and
[`plans/progressive-content-delivery.md`](../plans/progressive-content-delivery.md).

The workflow stages the Dockerfile, Go build inputs, generated API release,
Prayer Globe document, assets and geographic data, and the generated reader HTML
and its assets from the tested site build. The Cloud Run tag is `r-` plus the first 20 hex characters of a
SHA-256 over those staged paths and bytes. If that tag already exists, the
workflow reuses it without running Cloud Build or deploying a revision. Otherwise
it builds the staged Go image and deploys a new tagged revision. Either way, it
verifies the release ID, citations, reader, both Globe modes and CORS before publishing Pages.
Each frontend points at the matching immutable tag; retain tags needed for
rollbacks and cached pages, and never retarget an existing tag. The API accepts browser origins
`https://main-branch.com` and `https://www.main-branch.com`; it serves public
content only. Pages reader shells require JavaScript, with a link to the
server-hosted reader as the no-JavaScript fallback. That link opens the first
chapter or question; subsequent navigation works without JavaScript.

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
the Docker build context at `.tmp/backend-context`. The image serves only API
content, Westminster readers, the Prayer Globe and their assets (including linked
downloads). Links to the home page and Westminster Standards go back to Pages.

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

Do not force-push main or disable the check. Revert the offending change on a topic
branch, run CI and merge the repair through the same policy. A failing build or
backend smoke test never replaces the last successful Pages artifact. A retained,
previously tested Pages artifact can be redeployed while its matching Cloud Run
tag is still present; artifact retention is limited. Otherwise revert the change
through a checked PR and let its matching backend and Pages build deploy.
Never retarget an existing tag. A content or behavior error that passes existing tests
requires a regression scenario and repair, not merely another retry.
