import { createTimeline, panDomain, resetTimelineView, zoomDomain } from './timeline.js';
import { mountTimeline } from './timeline-browser.js';

const dayMs = 86400000;
const yearStart = (year) => Date.parse(`${String(year).padStart(4, '0')}-01-01`) / dayMs;
export const yearDate = (year) => ({ value: String(year).padStart(4, '0') });
export const yearPoint = (year) =>
  Number.isInteger(year) ? { kind: 'point', date: yearDate(year) } : { kind: 'unplaced' };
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

export async function loadStyles(timeout = 4000) {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./timeline-browser.css', import.meta.url);
  let timer;
  try {
    await new Promise((resolve, reject) => {
      const fail = () => {
        stylesheet.remove();
        reject(new Error('Graphiti stylesheet did not load'));
      };
      stylesheet.onload = resolve;
      stylesheet.onerror = fail;
      timer = setTimeout(fail, timeout);
      document.head.append(stylesheet);
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Mounts a Graphiti timeline with calendar ticks, a pinned axis, titled lanes and compact density.
 * `period` and every reported domain are fractional calendar years; IDs are the host record IDs.
 */
export function renderGraphiti({
  container,
  name,
  entries,
  edges = [],
  lanes,
  laneOf,
  placementOf,
  edgeYear = (record) => record.year,
  period,
  orientation,
  label,
  onRange,
  onNode,
  onEdge,
}) {
  const nodes = entries.map((record) => ({ id: record.id, kind: 'historical-body', record }));
  const ids = new Set(nodes.map(({ id }) => id));
  const links = edges
    .filter(({ from_id, to_id }) => ids.has(from_id) && ids.has(to_id))
    .map((record) => ({ id: record.id, kind: record.type, source: record.from_id, target: record.to_id, record }));
  const titles = new Map(lanes.map(({ id, title }) => [id, title]));
  const lane = ({ record }) => laneOf(record);
  const result = createTimeline(
    { nodes, edges: links },
    {
      placementOf: ({ record }) => placementOf(record),
      edgePlacementOf: ({ record }) => yearPoint(edgeYear(record)),
      isStructural: (edge) => edge.kind !== 'influence',
      lanes: { order: lanes.map(({ id }) => id).filter((id) => nodes.some((node) => lane(node) === id)), of: lane },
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
    name,
    nodeLabel: ({ record }) => label(record),
    laneTitle: (id) => titles.get(id),
    density: 'compact',
    initialView,
    onViewChange: ({ domain, selection }) => {
      onRange(years(domain));
      const changed = selected?.id !== selection?.id || selected?.kind !== selection?.kind;
      selected = selection;
      if (revealing || !changed || !selection) return;
      if (selection.kind === 'node') onNode(selection.id);
      else onEdge?.(model.graph.edge(selection.id).record);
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
