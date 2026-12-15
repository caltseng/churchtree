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
  edgePlacementOf = (record) => yearPoint(record.year),
  isStructural = (record) => record.type !== 'influence',
  period,
  orientation,
  label,
  groupTitle,
  edgeLabel,
  edgeTypeLabel,
  edgeGroupTitle,
  presentationData,
  maxPlotHeight,
  rotateLabels = false,
  lanePickerLabel,
  initialPresentation,
  onPresentationChange,
  onRange,
  onNode,
  onEdge,
  onSpatialFallback,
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
      edgePlacementOf: ({ record }) => edgePlacementOf(record),
      isStructural: ({ record }) => isStructural(record),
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
  const options = {
    name,
    nodeLabel: ({ record }) => label(record),
    edgeLabel: edgeLabel && (({ record }) => edgeLabel(record)),
    laneTitle: (id) => titles.get(id),
    density: 'compact',
    onViewChange: ({ domain, selection }) => {
      onRange(years(domain));
      const changed = selected?.id !== selection?.id || selected?.kind !== selection?.kind;
      selected = selection;
      if (revealing || !changed || !selection) return;
      if (selection.kind === 'node') onNode(selection.id);
      else onEdge?.(model.graph.edge(selection.id).record);
    },
  };
  let presentation = initialPresentation;
  let presentationObserver;
  const theme = () => (document.documentElement.dataset.theme === 'ink' ? 'dark' : 'light');
  function mountFlat(view) {
    const mounted = mountTimeline(container, model, {
      ...options,
      groupTitle: groupTitle && ((members) => groupTitle(members.map((member) => member.record.record))),
      edgeTypeLabel: edgeTypeLabel && (({ record }) => edgeTypeLabel(record)),
      edgeGroupTitle: edgeGroupTitle && ((edges) => edgeGroupTitle(edges.map(({ record }) => record))),
      presentationData: presentationData && {
        ...presentationData,
        shortLabel: ({ record }) => presentationData.shortLabel(record),
        role: ({ record }) => presentationData.role(record),
        relationshipPhrase: ({ record }) => presentationData.relationshipPhrase(record),
      },
      get maxPlotHeight() {
        return maxPlotHeight?.();
      },
      rotateLabels,
      lanePickerLabel,
      theme: theme(),
      initialView: view,
      initialPresentation: presentation,
    });
    // The host's orientation control is the reader's choice; keep narrow detail levels from reverting it.
    if (view.orientation === 'horizontal') mounted.setOrientation('horizontal');
    if (presentation && onPresentationChange) {
      // The pinned browser exposes its active panel in the DOM, not on the timeline handle.
      const panel = container.querySelector('.gt-relationships');
      const toggle = panel.previousElementSibling;
      const updateTooltip = () => {
        toggle.title = toggle.textContent;
      };
      updateTooltip();
      presentationObserver = new MutationObserver(() => {
        updateTooltip();
        presentation = panel.hidden ? 'calendar' : 'relationships';
        onPresentationChange(presentation);
      });
      presentationObserver.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    }
    return mounted;
  }
  let browser = mountFlat(initialView);
  let spatial = false;
  function setSpatial(mount3D) {
    if (Boolean(mount3D) === spatial) return;
    const view = browser.getView();
    const hadFocus = container.contains(document.activeElement);
    presentationObserver?.disconnect();
    browser.destroy();
    spatial = false;
    if (mount3D) {
      let mounted;
      try {
        mounted = mount3D(container, model, {
          ...options,
          name: `${name} in 3D`,
          laneLabel: (id) => titles.get(id) ?? id,
          initialView: view,
          onFallback(error) {
            // A failed WebGL mount can report before the renderer handle exists.
            queueMicrotask(() => {
              if (!mounted || browser !== mounted) return;
              setSpatial(null);
              onSpatialFallback(error);
            });
          },
        });
        browser = mounted;
        spatial = true;
        const stage = container.querySelector('.gt3d-stage');
        // Keep the canvas and entry list ahead of secondary controls in short viewports.
        stage.parentElement.prepend(stage, container.querySelector('.gt-catalogue'));
      } catch (error) {
        mounted?.destroy();
        spatial = false;
        container.replaceChildren();
        browser = mountFlat(view);
        onSpatialFallback(error);
      }
    } else browser = mountFlat(view);
    if (hadFocus) {
      const catalogue = container.querySelector('.gt-catalogue');
      const action = view.selection && JSON.stringify([view.selection.kind, view.selection.id]);
      const control = [...catalogue.querySelectorAll('button[data-gt-action]')].find(
        (button) => button.dataset.gtAction === action,
      );
      if (control) catalogue.open = true;
      (control || catalogue.querySelector('summary')).focus();
    }
  }
  const snapshot = () => ({ domain: years(browser.getView().domain) });
  onRange(snapshot().domain);
  return {
    snapshot,
    setSpatial,
    resize() {
      if (!spatial) browser.resize();
    },
    refreshTheme() {
      if (spatial) browser.refreshTheme?.();
      else container.querySelector('.graphiti-timeline').dataset.theme = theme();
    },
    reset() {
      if (spatial) browser.reset();
      else browser.fit();
    },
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
    clearSelection(restoreFocus = false) {
      // The 3D inspector records which control opened details; its close action restores focus.
      const close = restoreFocus && spatial && container.querySelector('.gt-inspector button[data-gt-control="close"]');
      if (close) {
        close.click();
        return;
      }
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
    destroy() {
      presentationObserver?.disconnect();
      browser.destroy();
      browser = null;
    },
  };
}
