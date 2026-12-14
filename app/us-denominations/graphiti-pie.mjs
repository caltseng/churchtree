// Published as shared/graphiti/affiliation-pie.js beside the pinned Graphiti modules.
import { createPieModel } from './pie.js';
import { mountPie } from './pie-browser.js';

export async function loadStyles() {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./pie-browser.css', import.meta.url);
  await new Promise((resolve, reject) => {
    stylesheet.onload = resolve;
    stylesheet.onerror = () => {
      stylesheet.remove();
      reject(new Error('Graphiti stylesheet did not load'));
    };
    document.head.append(stylesheet);
  });
}
export function renderAffiliationPie({ container, data, state, view, onNavigate }) {
  const lens = data.lenses[state.view];
  const parents = new Map(lens.panels.flatMap((panel) => panel.children.map((id) => [id, panel.parentId])));
  const panels = new Map(lens.panels.map((panel) => [panel.parentId, panel]));
  const ids = new Set([lens.rootId, ...parents.keys()]);
  const records = [...ids].map((id) => {
    const record = data.records[id];
    const panel = panels.get(id);
    const amount = { value: record.barValue, display: record.valueText, unit: 'of U.S. adults' };
    // The national root is all U.S. adults (100%); other parents without an estimate scale to their known children.
    const denominator =
      id === lens.rootId
        ? { value: 100, display: '100%', unit: 'of U.S. adults' }
        : record.barValue !== null
          ? amount
          : null;
    return {
      id,
      parentId: parents.get(id) || null,
      label: record.label,
      value:
        record.barValue !== null
          ? { kind: 'numeric', ...amount }
          : { kind: record.status, display: record.valueText, reason: record.reason || record.valueText },
      ...(panel
        ? {
            breakdown: {
              completeness:
                panel.coverage === 'selected' || panel.children.some((child) => data.records[child].barValue === null)
                  ? 'partial'
                  : 'complete',
              normalization: denominator ? 'denominator-or-sum' : 'known-sum',
              denominator,
            },
          }
        : {}),
    };
  });
  const result = createPieModel({ id: state.view, records });
  if (!result.ok) throw new Error(`Graphiti rejected the affiliation hierarchy: ${JSON.stringify(result.diagnostics)}`);
  const mounted = mountPie(container, result.value, {
    name: 'U.S. adult religious affiliations',
    initialState: {
      version: 1,
      hierarchyId: state.view,
      path: [...view.ancestors(data, state.view, state.group), state.group],
    },
    onStateChange: ({ path }) => onNavigate(path.at(-1)),
    onDetail: ({ id }) => onNavigate(id),
    describeMetadata: ({ id }) => {
      const source = view.sourceFor(data, data.records[id]);
      return `${source.publisher}; ${source.title}; ${source.row}. Full source and caveats follow the chart.`;
    },
  });
  if (!mounted.ok)
    throw new Error(`Graphiti could not mount the affiliation pie: ${JSON.stringify(mounted.diagnostics)}`);
  return mounted.value;
}
