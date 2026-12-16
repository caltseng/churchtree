import { createBarModel } from './bars.js';
import { mountBars } from './bars-browser.js';

export function renderComparisonBars({ container, data, state }) {
  const demographic = state.view === 'demographics';
  const population = demographic
    ? data.demographics.populations.find((row) => row.id === state.population)
    : data.attendance;
  const table = container.querySelector('table');
  const result = createBarModel({
    domain: [0, 100],
    records: population.records.map((record) => ({
      id: record.id,
      label: record.label,
      display: record.valueText,
      value:
        record.barValue !== null
          ? record.barValue
          : { kind: 'unplotted', reason: record.reason || 'Published upper threshold; no numeric bar.' },
    })),
  });
  if (!result.ok) throw new Error(`Graphiti rejected the comparison: ${JSON.stringify(result.diagnostics)}`);
  const host = document.createElement('div');
  const control = mountBars(host, result.value, {
    caption: table.caption.textContent,
    categoryHeader: demographic ? 'Affiliation' : 'Religious group (adult population)',
    valueHeader: demographic ? '% within selected population' : 'Monthly or more often',
    axisLabel: (value) => `${value}%`,
    textOnly: state.format === 'list',
  });
  host.querySelector('thead tr').deleteCell(-1);
  for (const row of host.querySelectorAll('[data-bar-id]')) {
    row.dataset[demographic ? 'demographic' : 'attendance'] = row.dataset.barId;
    const record = population.records.find((record) => record.id === row.dataset.barId);
    if (record.status) row.dataset.status = record.status;
    const details = row.querySelector('.gb-details');
    row.querySelector('.gb-value').append(...details.childNodes);
    details.remove();
  }
  table.replaceWith(host);
  return control;
}
