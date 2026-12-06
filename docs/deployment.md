# Deployment and repository policy

## Architecture

GitHub Pages hosts the static site; its publishing source is **GitHub Actions**,
not Deploy from a branch. There is no application backend.

`.github/workflows/site.yml` runs on PRs to main, pushes to main, and manual dispatch.
The `Build and test` job installs locked dependencies/browser, creates `dist/`, checks
syntax/data/assets, and runs the scenario suites. A main-only deploy job depends on
that success and publishes the exact uploaded artifact through `github-pages`.
PR builds never deploy. Only website assets and generated data go into the artifact;
research notes, scripts, docs and repository metadata do not.
Timing limits live in [`scripts/ci-budget.cjs`](../scripts/ci-budget.cjs). `npm test`/`npm run ci`
run every suite; hosted timings are the budget evidence.

Chromium is cached by runner OS, architecture and locked Playwright version; the
workflow defines the cache and install steps.

The runner is pinned to Ubuntu 24.04 because the pinned Playwright does not support
newer images. Do not change runner/browser versions independently without a passing hosted run.
Actions use immutable commit SHAs; Dependabot proposes dependency/action updates.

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
defines the domain, landing inventory and allowed public directories.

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
