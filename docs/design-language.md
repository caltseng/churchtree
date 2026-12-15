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

## Type and spacing

Georgia/Times for historical content and headings; system UI for controls,
metadata and graph labels. Prefer a 4px spacing rhythm, about 1.6 reading
line-height and touch targets of at least 44px. These are guidelines, not shared
tokens. Dark mode is an explicit choice, not an automatic system preference.

Church History keeps zoom and mobile date navigation in the graph frame,
clear of the scrollable plot and entries catalogue. The 3D view uses its own
camera zoom instead of duplicating the zoom buttons.
