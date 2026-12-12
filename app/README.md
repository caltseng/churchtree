# Application code

Application source, page templates, feature modules, tests, and build tools live
under `app/`. Shared runtime code is in `app/shared/`; site-wide build and
validation tools are in `app/scripts/`; feature-specific code stays grouped by
page.

Canonical history inputs live in [`../history/`](../history/README.md), static
assets and standalone sites in [`../static/`](../static/README.md), and research
notes outside the runtime in [`../research/`](../research/README.md). The root
`site.config.json` maps selected application files to their existing public
routes so source organization does not change published URLs.
