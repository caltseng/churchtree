import { createTimeline, panDomain, resetTimelineView, zoomDomain } from './timeline.js';
import { mountTimeline } from './timeline-browser.js';

const dayMs = 86400000;
const yearStart = (year) => Date.parse(`${String(year).padStart(4, '0')}-01-01`) / dayMs;
const date = (year) => ({ value: String(year).padStart(4, '0') });
const point = (year) => (Number.isInteger(year) ? { kind: 'point', date: date(year) } : { kind: 'unplaced' });
function fractionalYear(day) {
  const year = new Date(day * dayMs).getUTCFullYear();
  const start = yearStart(year);
  return year + (day - start) / (yearStart(year + 1) - start);
}
function fractionalDay(year) {
  const whole = Math.floor(year);
  const start = yearStart(whole);
  return start + (year - whole) * (yearStart(whole + 1) - start);
}

export async function loadStyles() {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./timeline-browser.css', import.meta.url);
  await new Promise((resolve, reject) => {
    stylesheet.onload = resolve;
    stylesheet.onerror = () => {
      stylesheet.remove();
      reject(new Error('Graphiti stylesheet did not load'));
    };
    document.head.append(stylesheet);
  });
}

export function renderGraphiti({
  container,
  entries,
  edges,
  period,
  orientation,
  label,
  isActive,
  onRange,
  onNode,
  onEdge,
}) {
  const nodes = entries.map((record) => ({ id: record.id, kind: 'historical-body', record }));
  const ids = new Set(nodes.map(({ id }) => id));
  const links = edges
    .filter(({ from_id, to_id }) => ids.has(from_id) && ids.has(to_id))
    .map((record) => ({ id: record.id, kind: record.type, source: record.from_id, target: record.to_id, record }));
  const family = ({ record }) => record.tradition_family || 'Other';
  const order = [...new Set(nodes.map(family))].sort();
  const result = createTimeline(
    { nodes, edges: links },
    {
      placementOf: ({ record }) => {
        if (!Number.isInteger(record.start_year)) return point(record.start_year);
        const start = date(record.start_year);
        if (Number.isInteger(record.end_year))
          return { kind: 'interval', start, end: { kind: 'known', date: date(record.end_year) } };
        return { kind: 'interval', start, end: { kind: isActive(record) ? 'ongoing' : 'unknown' } };
      },
      edgePlacementOf: ({ record }) => point(record.year),
      isStructural: (edge) => edge.kind !== 'influence',
      lanes: { order, of: family },
    },
  );
  if (!result.ok) throw new Error(`Graphiti rejected the timeline: ${JSON.stringify(result.diagnostics)}`);
  const model = result.value;
  const initialView = resetTimelineView(model, { start: 0, end: 1 }, orientation);
  if (period) initialView.domain = { start: fractionalDay(period[0]), end: fractionalDay(period[1]) };
  const years = ({ start, end }) => [fractionalYear(start), fractionalYear(end)];
  let selected = null;
  let revealing = false;
  const browser = mountTimeline(container, model, {
    name: 'Church History timeline (Graphiti pilot)',
    nodeLabel: ({ record }) => label(record),
    initialView,
    onViewChange: ({ domain, selection }) => {
      onRange(years(domain));
      const changed = selected?.id !== selection?.id || selected?.kind !== selection?.kind;
      selected = selection;
      if (revealing || !changed || !selection) return;
      if (selection.kind === 'node') onNode(selection.id);
      else onEdge(model.graph.edge(selection.id).record);
    },
  });
  const snapshot = () => ({ domain: years(browser.getView().domain) });
  onRange(snapshot().domain);
  return {
    snapshot,
    reset: browser.fit,
    step(factor) {
      if (!model.extent) return;
      const view = browser.getView();
      browser.setView({ ...view, domain: zoomDomain(view.domain, factor, 0.5, model.extent).domain });
    },
    pan(fraction) {
      if (!model.extent) return;
      const view = browser.getView();
      const delta = fraction * (view.domain.end - view.domain.start);
      browser.setView({ ...view, domain: panDomain(view.domain, delta, model.extent).domain });
    },
    clearSelection() {
      browser.setView({ ...browser.getView(), selection: null });
    },
    reveal(id) {
      revealing = true;
      try {
        return browser.reveal({ kind: 'node', id });
      } finally {
        revealing = false;
      }
    },
    destroy: browser.destroy,
  };
}
