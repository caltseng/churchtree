# Periodic QA / Audit Checklist

Run this checklist before major merges or data refreshes.

## Data integrity
- Run the data audit checklist: `docs/spec/data-audit-checklist.md`.
- `npm run check` validates IDs, edge endpoints and citation references.

## Visual QA
- Confirm year gridlines align with nodes and tooltips.
- Verify edge labels remain readable at all zoom levels.
- Check hover tooltips for nodes and edges render correctly.

## Build
- Re-run the bundle build: `npm run build`, then validate `dist/data/data.js`.

## Checklist
- [x] Run `docs/spec/data-audit-checklist.md`.
- [ ] Review visual alignment and hover behavior.
- [x] Rebuild `dist/data/data.js`.
