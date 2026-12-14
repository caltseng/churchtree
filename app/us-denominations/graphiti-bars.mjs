import { createBarModel } from './bars.js';
import { mountBars } from './bars-browser.js';

export async function loadStyles() {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./bars-browser.css', import.meta.url);
  await new Promise((resolve, reject) => {
    stylesheet.onload = resolve;
    stylesheet.onerror = () => {
      stylesheet.remove();
      reject(new Error('Graphiti bar stylesheet did not load'));
    };
    document.head.append(stylesheet);
  });
}

export function renderComparisonBars({ container, data, state }) {
  const demographic = state.view === 'demographics';
  const population = demographic
    ? data.demographics.populations.find((row) => row.id === state.population)
    : data.attendance;
  const table = container.querySelector('table');
  const focused = table.contains(document.activeElement) ? document.activeElement : null;
  const sources = new Map(
    [...table.querySelectorAll('tbody tr')].map((row) => [
      row.dataset.attendance || row.dataset.demographic,
      row.querySelector('.row-source'),
    ]),
  );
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
  for (const row of host.querySelectorAll('[data-bar-id]')) {
    row.dataset[demographic ? 'demographic' : 'attendance'] = row.dataset.barId;
    const record = population.records.find((record) => record.id === row.dataset.barId);
    if (record.status) row.dataset.status = record.status;
    row.querySelector('.gb-details').append(sources.get(record.id));
  }
  table.replaceWith(host);
  focused?.focus({ preventScroll: true });
  return control;
}
