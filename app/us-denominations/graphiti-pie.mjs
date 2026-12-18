import { createPieModel } from './pie.js';
import { mountPie } from './pie-browser.js';

const pieMotion = {
  level: 'full',
  transitions: true,
  entrance: false,
  feedback: false,
  dataChanges: false,
  stories: false,
};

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
  const levelOf = (group) => (panels.has(group) ? group : parents.get(group));
  const stateFor = (level) => ({
    version: 1,
    hierarchyId: state.view,
    path: [...view.ancestors(data, state.view, level), level],
  });
  let selected;
  let syncing = false;
  let plotTop;
  const mounted = mountPie(container, result.value, {
    name: 'U.S. adult religious affiliations',
    motion: pieMotion,
    initialState: stateFor(levelOf(state.group)),
    onStateChange: ({ path }) => {
      if (!syncing) navigate(path.at(-1));
    },
  });
  if (!mounted.ok)
    throw new Error(`Graphiti could not mount the affiliation pie: ${JSON.stringify(mounted.diagnostics)}`);
  const pie = mounted.value;
  const currentLevel = () => pie.getState().path.at(-1);
  const events = new AbortController();
  const capture = { capture: true, signal: events.signal };
  const plot = container.querySelector('.gp-chart > svg');
  const pane = container.closest('main');

  function navigate(group, focus) {
    const top = plotTop;
    plotTop = undefined;
    onNavigate(group, focus);
    if (top === undefined) return;
    const delta = plot.getBoundingClientRect().top - top;
    if (Math.abs(delta) >= 1) pane.scrollBy({ top: delta, behavior: 'instant' });
  }

  function leaveDetail() {
    const focused = container.ownerDocument.activeElement;
    const retainFocus = container.contains(focused);
    navigate(currentLevel(), !retainFocus);
    if (retainFocus && focused.matches(':focus-visible')) {
      const { top, bottom } = focused.getBoundingClientRect();
      const bounds = pane.getBoundingClientRect();
      if (top < bounds.top || bottom > bounds.bottom) {
        focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    }
  }

  // Graphiti owns panel drills; the host URL owns leaf details, including deep links and browser history.
  container.addEventListener(
    'click',
    (event) => {
      const target = event.target.closest('[data-gp-id], .gp-up, .gp-back');
      if (!target) return;
      // Capture before Graphiti renders or the host replaces the breadcrumbs and summary.
      plotTop = plot.getBoundingClientRect().top;
      const id = target.dataset.gpId;
      if (id ? panels.has(id) : !selected) return;
      event.stopPropagation();
      // Activating the selected leaf again keeps it selected; Escape and the center control leave details.
      if (id) {
        if (id !== selected) navigate(id);
      } else leaveDetail();
    },
    capture,
  );
  container.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || event.repeat) return;
      plotTop = plot.getBoundingClientRect().top;
      if (!selected) return;
      event.preventDefault();
      event.stopPropagation();
      leaveDetail();
    },
    capture,
  );

  function setGroup(group) {
    const level = levelOf(group);
    if (level !== currentLevel()) {
      syncing = true;
      try {
        const next = pie.setState(stateFor(level));
        if (!next.ok) throw new Error(`Graphiti rejected the affiliation level: ${JSON.stringify(next.diagnostics)}`);
      } finally {
        syncing = false;
      }
    }
    selected = group === level ? undefined : group;
    for (const mark of container.querySelectorAll('[data-gp-id]')) {
      const picked = mark.dataset.gpId === selected;
      mark.classList.toggle('is-selected', picked);
      if (mark.hasAttribute('aria-pressed')) mark.setAttribute('aria-pressed', String(picked));
    }
  }
  setGroup(state.group);
  return {
    setGroup,
    destroy() {
      events.abort();
      pie.destroy();
    },
  };
}
