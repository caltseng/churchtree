# Design language

Interface palettes are Parchment (default), Slate and Ink. Choose one under
**Site menu → Settings → Appearance**; the browser remembers it locally
(`churchtree.theme`) and **Reset to Parchment** clears it. The logo is fixed
(see the [logo record](../static/assets/brand/logos/README.md)); palettes never recolor it.

## Theme contract

- Load `/shared/theme.css` before a page's own stylesheet, then optionally `/shared/theme.js`
  synchronously in the head to apply the saved choice before paint. Nested pages
  use relative paths.
- `theme.css` is the single source of semantic roles (`--ct-*`) and palette
  values. Use `var(--ct-ROLE)` in CSS and SVG attributes; never copy literal
  palette colors into a page. Roles name meaning, not hue; add a role only when
  no existing one fits, and define it in every palette with `color-scheme`.
- Color is never the only signal: keep labels, selection outlines, dashed mixed
  relationships and a separately visible focus ring. Relationship colors keep the
  same meaning in every palette.
- Before renaming or removing a role, check the explorer and reader consumers.

## Graph rendering

The site shell and Compact lineage SVG use the shared `--ct-*` roles. The Graphiti
calendar adapter maps Parchment and Slate to Graphiti's light palette and Ink to
dark; this is a light/dark mapping, not a separate Graphiti palette for each site
theme. Calendar zoom transitions preserve the time anchors and use a crossfade
instead of moving elements when reduced motion is requested.

The Prayer Globe maps host palette roles for ocean, base land, covered land,
selected land, outlines and city markers to Graphiti's canvas tokens in
[`globe.css`](../app/prayer-globe/globe.css), with shared surface/text tokens for
labels. Coverage and selection use the same roles for every country; color is
not a per-country identity, a data scale or a substitute for the place list and
labels. The [Globe guide](prayer-globe.md#controls-and-links) describes the
renderer and host responsibilities.

## Type and spacing

Georgia/Times for historical content and headings; system UI for controls,
metadata and graph labels. Prefer a 4px spacing rhythm, about 1.6 reading
line-height. Dark mode is an explicit choice, not an automatic system preference.

[`app/shared/controls.css`](../app/shared/controls.css), loaded by every page through
`theme.css`, is the one control style for buttons, selects, text inputs, icon
buttons (`.icon-button`) and segmented toggles (`.segmented`). Its tokens keep
controls compact: `--ct-control-size` is 32px, or 36px on coarse pointers, with
`--ct-control-padding`, `--ct-control-gap`, `--ct-control-radius`, `--ct-control-font`
and `--ct-icon-size`. Page stylesheets size controls with these tokens and add
only layout or color; they do not restate base button rules.

The Church History calendar groups zoom and mobile date navigation with the
date range above the plot, clear of the presentation switch and scrollbars.
In narrow scrollports, the dates wrap below the presentation switch and the
explorer wordmark can wrap without reducing the buttons' touch targets.
Compact lineage keeps its own zoom strip, and 3D uses its native camera zoom.
