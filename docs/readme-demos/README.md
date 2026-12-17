# Refresh the README demos

These are six-second loops of the public, signed-out Main Branch site. The
recorder opens fresh Chromium contexts, uses public site data only, and draws a
cursor ring so readers can see where the pointer moves. It does not publish to
the site or modify the pages it records.

After the relevant changes are deployed to [main-branch.com](https://main-branch.com/),
use the repository's [Node and Playwright Chromium setup](../../README.md#run-and-test).
With FFmpeg on `PATH` (or its executable path in `FFMPEG`), run from the repo root:

```text
node docs/readme-demos/record.cjs
```

The script captures all four interactions, encodes 800 px wide GIFs at 12 fps,
and replaces the checked-in GIFs only after the new set meets the 5 MB per file
and 15 MB total limits. Keep the images here, outside `static/` and `dist/`.
Before committing, open the rendered README and check that each clip is
readable, returns to its starting view, and matches its alt text and caption.
