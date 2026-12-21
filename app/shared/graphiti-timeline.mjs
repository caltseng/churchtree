import { createTimeline, panDomain, resetTimelineView, zoomDomain } from './timeline.js';
import { mountTimeline } from './timeline-browser.js';

const dayMs = 86400000;
const yearStart = (year) => Date.parse(`${String(year).padStart(4, '0')}-01-01`) / dayMs;
export const yearDate = (year) => ({ value: String(year).padStart(4, '0') });
export function placementOf({ kind = 'point', start, end, ongoing = false, approximate = false }) {
  if (kind === 'unknown' || start == null) return { kind: 'unplaced' };
  const date = (value) => (typeof value === 'number' ? yearDate(value) : { value });
  if (kind === 'point') return { kind, date: approximate ? { ...date(start), approximate } : date(start) };
  if (kind === 'uncertain') return { kind, earliest: date(start), latest: date(end) };
  return {
    kind: 'interval',
    start: date(start),
    end: end != null ? { kind: 'known', date: date(end) } : { kind: ongoing ? 'ongoing' : 'unknown' },
  };
}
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
  placementOf: nodePlacementOf,
  edgePlacementOf = (record) => placementOf({ start: Number.isInteger(record.year) ? record.year : null }),
  isStructural = (record) => record.type !== 'influence',
  period,
  orientation,
  label,
  groupTitle,
  edgeLabel,
  edgeTypeLabel,
  edgeGroupTitle,
  presentationData,
  namedLineage,
  maxPlotHeight,
  inspector,
  rotateLabels = false,
  motion,
  initialPresentation,
  onPresentationChange,
  initialFocusedLane,
  onLaneFocusChange,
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
      placementOf: ({ record }) => nodePlacementOf(record),
      edgePlacementOf: ({ record }) => edgePlacementOf(record),
      isStructural: ({ record }) => isStructural(record),
      lanes: { order: lanes.map(({ id }) => id).filter((id) => nodes.some((node) => lane(node) === id)), of: lane },
    },
  );
  if (!result.ok) throw new Error(`Graphiti rejected the timeline: ${JSON.stringify(result.diagnostics)}`);
  const model = result.value;
  const initialView = resetTimelineView(model, { start: 0, end: 1 }, orientation);
  if (period) initialView.domain = { start: fractionalDay(period[0]), end: fractionalDay(period[1]) };
  if (model.lanes.includes(initialFocusedLane)) initialView.focusedLane = initialFocusedLane;
  let focusedLane = initialView.focusedLane;
  const years = ({ start, end }) => [fractionalYear(start), fractionalYear(end)];
  let selected = null;
  let revealing = false;
  const options = {
    name,
    nodeLabel: ({ record }) => label(record),
    edgeLabel: edgeLabel && (({ record }) => edgeLabel(record)),
    laneTitle: (id) => titles.get(id),
    density: 'compact',
    ...(motion && { motion }),
    onViewChange: ({ domain, selection, focusedLane: lane }) => {
      if (focusedLane !== lane) {
        focusedLane = lane;
        onLaneFocusChange?.(lane);
      }
      onRange?.(years(domain));
      const changed = selected?.id !== selection?.id || selected?.kind !== selection?.kind;
      selected = selection;
      if (revealing || !changed || !selection) return;
      if (selection.kind === 'node') onNode(selection.id);
      else onEdge?.(model.graph.edge(selection.id).record);
    },
  };
  let presentation = initialPresentation;
  let calendarOptions = namedLineage;
  const theme = () => (document.documentElement.dataset.theme === 'ink' ? 'dark' : 'light');
  function mountFlat(view) {
    let relationshipsPanel;
    const mounted = mountTimeline(container, model, {
      ...options,
      groupTitle: groupTitle && ((members) => groupTitle(members.map((member) => member.record.record))),
      edgeTypeLabel: edgeTypeLabel && (({ record }) => edgeTypeLabel(record)),
      edgeGroupTitle: edgeGroupTitle && ((edges) => edgeGroupTitle(edges.map(({ record }) => record))),
      presentationData: presentationData && {
        ...presentationData,
        shortLabel: ({ record }) => presentationData.shortLabel(record),
        role: ({ record }) => presentationData.role(record),
        relationshipPhrase: ({ record }) => {
          const note = calendarOptions && presentationData.lineagePhrase?.(record);
          // Graphiti changes panel visibility before rendering the selection and notifying the host.
          const inRelationships = relationshipsPanel ? !relationshipsPanel.hidden : presentation === 'relationships';
          return note && !inRelationships ? note : presentationData.relationshipPhrase(record);
        },
      },
      namedLineage: calendarOptions ?? undefined,
      get maxPlotHeight() {
        return maxPlotHeight?.();
      },
      rotateLabels,
      inspector,
      ...(calendarOptions && motion && { motion: { ...motion, playback: false } }),
      theme: theme(),
      initialView: view,
      initialPresentation: presentation,
      onPresentationChange,
    });
    relationshipsPanel = container.querySelector('.gt-relationships');
    // The host's orientation control is the reader's choice; keep narrow detail levels from reverting it.
    if (view.orientation === 'horizontal') mounted.setOrientation('horizontal');
    return mounted;
  }
  let browser = mountFlat(initialView);
  if (calendarOptions && initialView.focusedLane && !period && initialPresentation !== 'relationships') browser.fit();
  onLaneFocusChange?.(browser.getView().focusedLane);
  let spatial = false;
  let unavailableView;
  const currentView = () => browser?.getView() ?? unavailableView;
  function setSpatial(mount3D, nextCalendarOptions = calendarOptions) {
    if (browser && Boolean(mount3D) === spatial && nextCalendarOptions === calendarOptions) return;
    calendarOptions = nextCalendarOptions;
    const view = currentView();
    const hadFocus = container.contains(document.activeElement);
    if (browser && !spatial && initialPresentation !== undefined) presentation = browser.presentation();
    browser?.destroy();
    browser = null;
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
        browser = null;
        unavailableView = view;
        spatial = false;
        container.replaceChildren();
        onSpatialFallback(error);
        return;
      }
    } else browser = mountFlat(view);
    if (!hadFocus) return;
    const action = view.selection && JSON.stringify([view.selection.kind, view.selection.id]);
    if (spatial) {
      const catalogue = container.querySelector('.gt3d .gt-catalogue');
      const control = [...catalogue.querySelectorAll('button[data-gt-action]')].find(
        (button) => button.dataset.gtAction === action,
      );
      if (control) catalogue.open = true;
      (control || catalogue.querySelector('summary')).focus();
    } else {
      const toggle = container.querySelector('.gt-lists-toggle:not([hidden])');
      if (!toggle?.checkVisibility()) {
        container.querySelector('.gt-presentation-switch')?.focus({ preventScroll: true });
        return;
      }
      if (!action) {
        toggle.focus({ preventScroll: true });
        return;
      }
      toggle.click();
      const control = [...container.querySelectorAll('.gt-lists-index button[data-gt-action]')].find(
        (button) => button.dataset.gtAction === action,
      );
      control?.focus({ preventScroll: true });
    }
  }
  const snapshot = () => ({ domain: years(currentView().domain) });
  function namedCamera(button) {
    if (!calendarOptions || spatial || browser?.presentation() !== 'calendar') return false;
    const control = container.querySelector(`.gt-controls button[aria-label="${button}"]`);
    if (!control) return false;
    control.click();
    return true;
  }
  onRange?.(snapshot().domain);
  return {
    snapshot,
    setOrientation(orientation) {
      if (!spatial) browser?.setOrientation(orientation);
    },
    presentation: () => (!spatial && browser ? browser.presentation() : (presentation ?? 'calendar')),
    setSpatial,
    resize() {
      if (!spatial) browser?.resize();
    },
    refreshTheme() {
      if (spatial) browser.refreshTheme?.();
      else if (browser) container.querySelector('.graphiti-timeline').dataset.theme = theme();
    },
    reset() {
      if (spatial) browser.reset();
      else browser?.fit();
    },
    step(factor) {
      if (!browser || !model.extent) return;
      if (namedCamera(factor > 1 ? 'Zoom in' : 'Zoom out')) return;
      const view = browser.getView();
      browser.setView({ ...view, domain: zoomDomain(view.domain, factor, 0.5, model.extent).domain });
    },
    pan(fraction) {
      if (!browser || !model.extent) return;
      if (namedCamera(fraction < 0 ? 'Pan earlier' : 'Pan later')) return;
      const view = browser.getView();
      const delta = fraction * (view.domain.end - view.domain.start);
      browser.setView({ ...view, domain: panDomain(view.domain, delta, model.extent).domain });
    },
    selection: () => currentView()?.selection ?? null,
    clearSelection(restoreFocus = false) {
      // The 3D inspector records which control opened details; its close action restores focus.
      const close = restoreFocus && spatial && container.querySelector('.gt-inspector button[data-gt-control="close"]');
      if (close) {
        close.click();
        return;
      }
      container.querySelector('.gt-preview.gt-selection-card:not([hidden]) .gt-preview-close')?.click();
      browser?.setView({ ...browser.getView(), selection: null });
    },
    reveal(id) {
      revealing = true;
      try {
        return browser?.reveal({ kind: 'node', id });
      } finally {
        revealing = false;
      }
    },
    revealEdge(id) {
      if (spatial || !browser || !model.graph.edge(id)) return;
      if (browser.presentation() === 'relationships') container.querySelector('.gt-presentation-switch').click();
      browser.reveal({ kind: 'edge', id });
    },
    destroy() {
      browser?.destroy();
      browser = null;
    },
  };
}
