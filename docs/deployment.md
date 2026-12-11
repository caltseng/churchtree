# Deployment and repository policy

## Architecture

GitHub Pages hosts the static site; its publishing source is **GitHub Actions**,
not Deploy from a branch. There is no application backend. See
[`.github/workflows/site.yml`](../.github/workflows/site.yml) for the build, test and
deploy jobs: PR builds never deploy, and only a passing main build publishes `dist/`.
Timing limits live in [`scripts/ci-budget.cjs`](../scripts/ci-budget.cjs). Do not change
the pinned runner or browser versions without a passing hosted run.

## Proposed Go deployment (not yet production)

The Go service serves the built site, individual reader pages and release-pinned
content APIs from one image. `npm run build`, `npm run build:server` and
`npm run test:backend` prepare and check the local release. The image contains
only the public `dist/` output, generated reader pages and public API release;
it must not include the full validation bundle or research inputs. See
[`Dockerfile`](../Dockerfile) and
[`plans/progressive-content-delivery.md`](../plans/progressive-content-delivery.md).

The intended production front end is Firebase Hosting with a pinned Cloud Run
rewrite. Hosting exact files take precedence over rewrites, so the Hosting
public directory must not contain files that shadow the service routes.
Firebase requires public Cloud Run ingress for native rewrites and imposes a
60-second timeout. Pinning the revision couples Hosting rollback to the service
revision. Cloud Run's direct URL remains reachable and must serve only public
content. Hosting transfer and storage quotas are project-wide; Cloud Run,
builds, image storage and transfer can incur additional usage charges. Budget
alerts do not cap charges.

Before switching production, deploy and test an isolated staging service and
Hosting site, including direct and rewritten HTTPS routes, citations, release
skew, reader navigation and rollback. Configure the custom domain with
Firebase's Advanced Setup and verify ownership and TLS before changing traffic.
Record current DNS and Pages settings; preserve unrelated records and the
Word Made Fire forward. Keep Pages serving the existing release until cutover
is verified. The current workflow deploys `dist/` to Pages on main and cannot
publish the backend-dependent shell safely on its own. Do not merge this change
until the production deployment and rollback sequence is ready.

References: [Firebase Cloud Run rewrites](https://firebase.google.com/docs/hosting/cloud-run),
[Hosting configuration](https://firebase.google.com/docs/hosting/full-config),
[Hosting pricing](https://firebase.google.com/docs/hosting/usage-quotas-pricing),
and [custom domains](https://firebase.google.com/docs/hosting/custom-domain).

## Live GitHub policy

The active ruleset is [Protect main with passing site checks](https://github.com/caltseng/churchtree/rules/27265401).
Its checked-in template is `.github/rulesets/main.json`:

- Require a PR to main and the `Build and test` status check.
- Require the branch to be up to date and review conversations resolved.
- Block force pushes and branch deletion; no bypass actors.
- Zero mandatory approving reviewers for the current solo workflow. Passing CI
  and the branch rules remain mandatory; do not conflate this with a human review.

A JSON file alone does not enforce rules. Verify the GitHub ruleset's active state.
Repository auto-merge is enabled. `.github/workflows/auto-merge.yml` merges passing,
trusted same-repository non-draft PRs at the exact tested head through the normal
merge API, without checking out PR code, then dispatches the main workflow. Set
repository variable `MAIN_BRANCH_AUTOMERGE=false` to pause it.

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
branch, run CI and merge the repair through the same policy. A failing build never
replaces the last successful Pages artifact. A content/behavior error that passes
existing tests requires a regression scenario and repair, not merely another retry.
