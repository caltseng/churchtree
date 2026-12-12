# Static content

Static assets and standalone site sources live under `static/`. Shared Main
Branch images are in `assets/`; the unlisted Pink and missions experiences are
in `standalone/`. The build allowlists and copies these sources into the
existing `dist/assets/`, `dist/pink/`, and `dist/missions/` routes.

Application code is in [`../app/`](../app/README.md), curated history inputs in
[`../history/`](../history/README.md), and research notes in
[`../research/`](../research/README.md). Keep generated bundles and deployment
output out of this source directory.
