/* Shared by the offline generator and browser; inputs are the intentional public projection. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../shared/html-escape.js'));
  else root.USAffiliationView = factory(root.HTMLEscape);
})(typeof globalThis === 'object' ? globalThis : this, function (htmlEscape) {
  'use strict';
  const { esc, citationMarker } = htmlEscape;
  const partial =
    'Published detail covers selected reported affiliations, not an exhaustive inventory. No residual is inferred. Totals and children may differ because of rounding or available detail.';
  const complete =
    'Published estimates are independently rounded and need not add to the parent or to 100%. No residual is inferred.';
  function members(data, lens) {
    return new Set([data.lenses[lens].rootId, ...data.lenses[lens].panels.flatMap((p) => p.children)]);
  }
  function ancestors(data, lens, id) {
    if (lens === 'attendance' || lens === 'demographics') return [];
    const parents = new Map(data.lenses[lens].panels.flatMap((p) => p.children.map((child) => [child, p.parentId])));
    const result = [];
    let parent = parents.get(id);
    while (parent) {
      result.unshift(parent);
      parent = parents.get(parent);
    }
    return result;
  }
  function normalize(data, input) {
    if (input.view === 'demographics') {
      const dimension = data.demographics.dimensions.some((row) => row.id === input.dimension)
        ? input.dimension
        : 'age';
      const populations = data.demographics.populations.filter((row) => row.dimension === dimension);
      const population = populations.some((row) => row.id === input.population) ? input.population : populations[0].id;
      return {
        view: 'demographics',
        group: null,
        dimension,
        population,
        format: input.format === 'list' ? 'list' : 'chart',
      };
    }
    if (input.view === 'attendance') {
      return { view: 'attendance', group: null, format: input.format === 'list' ? 'list' : 'chart' };
    }
    const lens = Object.hasOwn(data.lenses, input.view) ? input.view : 'families';
    let group = input.group || 'us-adults';
    if (!members(data, lens).has(group)) {
      group =
        Object.hasOwn(data.records, group) && data.records[group].scope.affiliation === 'protestant'
          ? 'protestant'
          : 'us-adults';
    }
    return { view: lens, group, format: input.format === 'list' ? 'list' : 'chart' };
  }
  function readURL(data, search) {
    const params = new URLSearchParams(search);
    const one = (key) => (params.getAll(key).length === 1 ? params.get(key) : null);
    const input = {
      view: one('view'),
      group: one('group'),
      format: one('format'),
      dimension: one('dimension'),
      population: one('population'),
    };
    const state = normalize(data, input);
    const corrected =
      (params.has('view') && input.view !== state.view) ||
      (params.has('group') && input.group !== state.group) ||
      (params.has('dimension') && input.dimension !== state.dimension) ||
      (params.has('population') && input.population !== state.population) ||
      (params.has('format') && input.format !== state.format) ||
      [...params.keys()].some(
        (key) =>
          !['view', 'group', 'format', 'dimension', 'population'].includes(key) || params.getAll(key).length !== 1,
      );
    return { state, corrected };
  }
  function query(state) {
    const params = new URLSearchParams({ view: state.view });
    if (state.view === 'demographics') {
      params.set('dimension', state.dimension);
      params.set('population', state.population);
    } else if (state.view !== 'attendance') params.set('group', state.group);
    if (state.format === 'list') params.set('format', 'list');
    return '?' + params.toString();
  }
  function panelFor(data, state) {
    if (state.view === 'attendance' || state.view === 'demographics') return undefined;
    return data.lenses[state.view].panels.find((p) => p.parentId === state.group);
  }
  function link(source) {
    return `<a href="${esc(source.url)}">${esc(source.title)}</a>`;
  }
  function sourceFor(data, record) {
    const { contextId, row, path } = record.source;
    const context = data.sourceContexts[contextId];
    if (!context || !Object.hasOwn(data.sources, context.sourceId)) {
      throw new Error(`Unknown citation context: ${contextId}`);
    }
    const { sourceId, ...details } = context;
    return { ...data.sources[sourceId], ...details, row, ...(path === undefined ? {} : { path }) };
  }
  function citation(source) {
    return `${esc(source.publisher)} (${esc(source.publicationDate)}), ${link(source)}.
      ${esc(source.locator)}; column: ${esc(source.column)}.`;
  }
  function rowLocator(source) {
    return esc(source.path ? source.path.join(' > ') : source.row);
  }
  function recordMarkers(data) {
    const numbers = new Map(Object.keys(data.sourceContexts).map((id, i) => [id, i + 1]));
    return (record) => {
      const id = record.source.contextId;
      const number = numbers.get(id);
      const source = sourceFor(data, record);
      return '&nbsp;' + citationMarker(number, `estimate-source-${number}`, source.publisher);
    };
  }
  function sourceRecords(data, records, notes = () => '') {
    const groups = new Map();
    for (const record of records) {
      const source = sourceFor(data, record);
      const id = record.source.contextId;
      if (!groups.has(id)) groups.set(id, { source, rows: [] });
      groups
        .get(id)
        .rows.push(`<li><strong>${esc(record.label)}</strong>: ${rowLocator(source)}.${notes(record)}</li>`);
    }
    const numbers = new Map(Object.keys(data.sourceContexts).map((id, i) => [id, i + 1]));
    return `<h3>Sources by estimate</h3>${[...groups]
      .map(
        ([
          id,
          { source, rows },
        ]) => `<p id="estimate-source-${numbers.get(id)}" tabindex="-1"><strong>[${numbers.get(id)}]</strong> ${citation(source)}</p>
        <ul class="source-records">${rows.join('')}</ul>${source.caveat ? `<p>${esc(source.caveat)}</p>` : ''}`,
      )
      .join('')}`;
  }
  function context(data) {
    return `<p class="source-context">Pew Research Center, 2023-24 Religious Landscape Study, published ${esc(data.study.publicationDate)}.
      Fielded July 17, 2023-March 4, 2024; 36,908 adults in the 50 U.S. states and D.C.
      Adult religious self-identification. <strong>Share of U.S. adults</strong>, not membership rolls or children.</p>
      <p class="credit">${data.reuse.notices.map(esc).join(' ')}. ${esc(data.reuse.disclaimer)}
      <a href="#methodology">Methods, classification, questionnaire and reuse</a>.</p>`;
  }
  function affiliationNotes(record) {
    return ` Published label: ${esc(record.sourceLabel)}. ${kind(record)}.
      ${record.scope.tradition ? `Pew tradition: ${esc(record.scope.tradition.replace(/-/g, ' '))}.` : ''}
      ${record.reason ? esc(record.reason) : ''}`;
  }
  const kind = (record) => esc(record.kind.replace(/-/g, ' '));
  function estimate(record) {
    return `${esc(record.valueText)}${record.id === 'us-adults' ? '' : ' of U.S. adults'}`;
  }
  function credit(data) {
    return `<p class="credit">${data.reuse.notices.map(esc).join(' ')}.</p>`;
  }
  function info(label, body) {
    return `<details class="info-detail"><summary><span aria-hidden="true">&#9432;</span> Estimate notes<span class="visually-hidden">: sources and methods for ${esc(label)}</span></summary>
      <div class="info-body">${body}</div></details>`;
  }
  const fmt = (n) => String(Math.round(n * 1000) / 1000);
  function pieDenominator(data, panel) {
    return panel.parentId === 'us-adults' ? 100 : data.records[panel.parentId].barValue;
  }
  function row(data, state, id, staticMode, markers) {
    const record = data.records[id];
    const target = { ...state, group: id };
    const expandable = Boolean(panelFor(data, target));
    const swatch = staticMode ? '' : '<span class="swatch swatch-empty" aria-hidden="true"></span>';
    const name = expandable
      ? `<a class="row-target" data-group="${esc(id)}" href="${query(target)}${staticMode ? '#static-' + state.view + '-' + id : ''}">${swatch}${esc(record.label)} <span aria-hidden="true">&rsaquo;</span></a>`
      : staticMode
        ? `<span class="row-name">${esc(record.label)}</span>`
        : `<a class="row-detail" data-group="${esc(id)}" href="${query(target)}">${swatch}${esc(record.label)} <span aria-hidden="true">&rsaquo;</span></a>`;
    return `<div class="estimate-row" data-record="${esc(id)}" data-status="${esc(record.status)}">
      <div class="row-label">${name}<strong class="national-value">${estimate(record)}${markers(record)}</strong></div>
      ${record.status === 'threshold' ? '<small>Upper threshold; no slice.</small>' : ''}
      ${['unavailable', 'suppressed'].includes(record.status) ? `<small>${esc(record.reason)}; no slice.</small>` : ''}
      </div>`;
  }
  function pieNotes(data, panel) {
    const unsliced = panel.children.filter((id) => data.records[id].barValue === null);
    const numeric = panel.children.filter((id) => data.records[id].barValue !== null);
    const sum = numeric.reduce((total, id) => total + data.records[id].barValue, 0);
    const whole = pieDenominator(data, panel);
    const shown = whole !== null && whole - sum > 0.05 && sum > 0;
    return `<div id="pie-notes" class="pie-notes">
      ${
        whole !== null && sum > whole + 0.05
          ? `<span>Rounded slices total ${fmt(sum)}%, above the published ${fmt(whole)}%, so the circle is scaled to their total.</span>`
          : ''
      }
      ${
        shown
          ? `<span class="pie-key"><span class="swatch swatch-gap" aria-hidden="true"></span>${
              panel.coverage === 'selected' || unsliced.length
                ? 'Hatched: coverage not itemized as numeric estimates. Not an estimate; no residual is inferred.'
                : 'Hatched: rounding gap, not an unlisted group.'
            }</span>`
          : ''
      }
      ${sum === 0 ? '<span>No positive published estimates to draw.</span>' : ''}
      ${unsliced.length ? `<span class="pie-key">No slice: ${unsliced.map((id) => `${esc(data.records[id].label)} (${esc(data.records[id].valueText)})`).join(', ')}; thresholds and unavailable values are not drawn.</span>` : ''}
      </div>`;
  }
  function precisionNote(data, ids) {
    const selected = ids.filter((id) => Object.hasOwn(data.interactiveStrings, id));
    return selected.length
      ? `<p class="precision-note">Report decimals shown. Pew's interactive separately displays
      ${selected.map((id) => `${esc(data.records[id].label)} ${esc(data.interactiveStrings[id])}`).join('; ')}.</p>`
      : '';
  }
  const precisionDetail =
    '<p>Report decimals and interactive displays are independently published strings, not re-rounded report cells; ordinary rounding does not explain 11.5% versus 11%.</p>';
  const helpText =
    '<p>Select a slice or its linked row. Use Tab and Enter to navigate by keyboard. At the final level, the pie keeps that slice highlighted. The centre, Back, Reset and breadcrumbs go back out. List shows the same values without the pie.</p>';
  function coverageLine(panel) {
    return panel.coverage === 'selected' ? '<p class="coverage">Selected published detail, not every group.</p>' : '';
  }
  function pieMethod(data, panel) {
    const whole = pieDenominator(data, panel);
    const total = panel.children.reduce((sum, id) => sum + (data.records[id].barValue ?? 0), 0);
    return `<p>Published denominator: ${whole === null ? 'none; angles use the known total' : `${fmt(whole)}% of U.S. adults`}. Known numeric total: ${fmt(total)}%.</p>`;
  }
  function panelContext(data, state, panel) {
    const source = data.sources[panel.sourceId];
    const ids = [panel.parentId, ...panel.children];
    return info(
      data.records[state.group].label,
      `<p>${panel.coverage === 'selected' ? partial : complete}</p>
      <p class="panel-source">Hierarchy: ${link(source)}; ${esc(panel.locator)}.</p>
      ${pieMethod(data, panel)}
      ${sourceRecords(
        data,
        ids.map((id) => data.records[id]),
        affiliationNotes,
      )}
      ${ids.some((id) => Object.hasOwn(data.interactiveStrings, id)) ? precisionDetail : ''}
      ${context(data)}${helpText}`,
    );
  }
  function renderView(data, state) {
    if (state.view === 'demographics') return renderDemographics(data, state);
    if (state.view === 'attendance') return renderAttendance(data, state.format);
    const record = data.records[state.group];
    const panel = panelFor(data, state);
    const markers = recordMarkers(data);
    const path = ancestors(data, state.view, state.group);
    const chart = state.format === 'chart';
    const displayedPanel = panel ?? (chart ? panelFor(data, { ...state, group: path.at(-1) }) : undefined);
    return `<div data-affiliation-content>
      ${
        path.length
          ? `<nav aria-label="Affiliation breadcrumb"><ol class="breadcrumbs">${path
              .map(
                (id) =>
                  `<li><a data-group="${esc(id)}" href="${query({ ...state, group: id })}">${esc(data.records[id].label)}</a></li>`,
              )
              .join('')}</ol></nav>`
          : ''
      }</div>
      <section class="affiliation-panel" aria-labelledby="group-heading">
      <div class="affiliation-summary" data-affiliation-content>
      <h2 id="group-heading" tabindex="-1" aria-current="page">${esc(record.label)}</h2>
      <p class="selected-estimate">${
        state.group === 'us-adults' ? 'Share of U.S. adults' : `<strong>${estimate(record)}</strong>`
      }${record.status === 'threshold' ? ' &middot; upper threshold; no slice' : ''}${markers(record)}</p>
      ${panel ? '' : '<p class="leaf-note">No finer breakdown is published.</p>'}
      ${credit(data)}
      </div>
      <div class="chart pie-chart" data-format="${state.format}">
      ${chart ? '<div class="affiliation-graphiti"></div>' : ''}
      <div class="affiliation-evidence" data-affiliation-content>
      ${displayedPanel ? coverageLine(displayedPanel) + pieNotes(data, displayedPanel) : ''}
      ${precisionNote(data, displayedPanel ? [displayedPanel.parentId, ...displayedPanel.children] : [state.group])}
      ${
        displayedPanel
          ? panelContext(data, state, displayedPanel)
          : info(
              record.label,
              `${sourceRecords(data, [record], affiliationNotes)}
      ${Object.hasOwn(data.interactiveStrings, state.group) ? precisionDetail : ''}${context(data)}`,
            )
      }</div>
      <div data-affiliation-content>${panel ? `<ol class="estimate-list">${panel.children.map((id) => `<li>${row(data, state, id, false, markers)}</li>`).join('')}</ol>` : ''}</div>
      </div></section>`;
  }
  function renderAttendance(data, format, staticMode = false, markers = recordMarkers(data)) {
    const attendance = data.attendance;
    return `<h2 id="${staticMode ? 'static-attendance-heading' : 'group-heading'}" tabindex="-1">Religious service attendance</h2>
      <p><strong>${esc(attendance.denominatorLabel)}</strong>. ${esc(attendance.metric)}, excluding weddings and funerals.</p>
      <p>Self-reports; each row has its own adult population. Selected published rows, not a partition to sum.</p>
      <div class="chart attendance-chart" data-format="${format}">
      <p>Fixed scale: 0-100%, ${esc(attendance.axisLabel)}.</p>
      <table class="attendance-table"><caption>Monthly-or-more in-person attendance, 2023-24</caption>
      <thead><tr><th scope="col">Religious group (adult population)</th><th scope="col">Monthly or more often</th></tr></thead>
      <tbody>${attendance.records
        .map(
          (record) => `<tr data-attendance="${esc(record.id)}">
        <th scope="row">${esc(record.label)}</th>
        <td><strong>${esc(record.valueText)}</strong>${markers(record)}</td>
      </tr>`,
        )
        .join('')}</tbody></table></div>
      ${
        staticMode
          ? `<p>Question: ${esc(attendance.question)} ${link(data.sources[attendance.instrumentSourceId])},
      ${esc(attendance.instrumentLocator)}. ${esc(attendance.caveat)}</p>
      <p>${esc(attendance.responseDefinition)} Not denomination-level estimates or virtual attendance.
      Whole-percent estimates are retained as published, without summing rounded frequency cells.</p>
      <p>${link(data.sources.report)}, printed p. 165 (PDF p. 166).
      <a href="#methodology">Study methods and reuse</a>.</p>`
          : `${credit(data)}${info(
              'religious service attendance',
              `
      ${sourceRecords(data, attendance.records, (record) => ` Published label: ${esc(record.sourceLabel)}.`)}
      <p class="panel-source">Also in ${link(data.sources.report)}, printed p. 165 (PDF p. 166).</p>
      <p class="source-context">2023-24 Religious Landscape Study, published ${esc(data.study.publicationDate)}.
      Fielded July 17, 2023-March 4, 2024; 36,908 adults in the 50 U.S. states and D.C.
      <strong>${esc(attendance.denominatorLabel)}</strong>. ${esc(attendance.responseDefinition)}
      Not denomination-level estimates or virtual attendance; this comparison does not inherit an affiliation focus.</p>
      <p>Question: ${esc(attendance.question)} ${link(data.sources[attendance.instrumentSourceId])},
      ${esc(attendance.instrumentLocator)}. ${esc(attendance.caveat)}</p>
      <p>Selected twelve published population rows, not an exhaustive inventory.
      Nonresponses are not shown in the source table; rounded figures need not add to subtotals.
      Whole-percent estimates are retained as published, without summing rounded frequency cells.
      The national margin of error is &plusmn;0.8 percentage points at 95% confidence, not a margin for every subgroup.
      ${link(data.sources.methods)}; ${link(data.sources.classification)}.</p>
      <p class="credit">${esc(data.reuse.disclaimer)}
      <a href="${esc(data.reuse.termsUrl)}">Pew Terms of Use</a>; <a href="#methodology">Methods and excerpt reuse limits</a>.</p>`,
            )}`
      }`;
  }
  function renderDemographics(data, state, staticMode = false, markers = recordMarkers(data)) {
    const demographics = data.demographics;
    const population = demographics.populations.find((row) => row.id === state.population);
    const dimension = demographics.dimensions.find((row) => row.id === population.dimension);
    return `<h2 id="${staticMode ? 'static-demographics-' + population.id + '-heading' : 'group-heading'}" tabindex="-1">Affiliations within ${esc(population.label)}</h2>
      <p><strong>Denominator: ${esc(population.denominatorLabel)}</strong>. Each percentage is within this population, not its share of a religion.</p>
      <div class="chart demographic-chart" data-format="${state.format}">
      <p>Fixed scale: 0-100% of the selected demographic population.</p>
      <table class="attendance-table"><caption>Selected broad affiliations within ${esc(population.denominatorLabel)}, 2023-24</caption>
      <thead><tr><th scope="col">Affiliation</th><th scope="col">% within selected population</th></tr></thead>
      <tbody>${population.records
        .map(
          (record) => `<tr data-demographic="${esc(record.id)}" data-status="${esc(record.status)}">
        <th scope="row">${esc(record.label)}</th>
        <td><strong>${esc(record.valueText)}</strong>
        ${record.status === 'threshold' ? '<small>Published upper threshold; no numeric bar.</small>' : ''}
        ${record.reason ? `<small>${esc(record.reason)}; no numeric bar.</small>` : ''}${markers(record)}</td>
      </tr>`,
        )
        .join('')}</tbody></table></div>
      ${
        staticMode
          ? `<p>${esc(population.nonresponse)} ${esc(population.uncertainty)}</p>
      <p><a href="#static-demographic-notes">Demographic definitions and caveats</a>;
      <a href="#methodology">study methods and reuse</a>.</p>`
          : `<p>${esc(dimension.definition)}</p>
      <p class="coverage">${esc(demographics.caveat)}</p>
      ${credit(data)}${info(
        population.label,
        `
      <p>${esc(population.nonresponse)} ${esc(population.uncertainty)}</p>
      ${sourceRecords(data, population.records)}
      <p class="source-context">Pew Research Center, 2023-24 Religious Landscape Study, published ${esc(data.study.publicationDate)}.
      Fielded July 17, 2023-March 4, 2024 in the 50 U.S. states and D.C.
      Measure: ${esc(demographics.metric)}. Denominator: ${esc(population.denominatorLabel)}.</p>
      <p>${esc(dimension.instrumentLocator)} ${link(demographics.questionnaire)}; ${link(data.sources.methods)}; ${link(data.sources.classification)}.
      Religious identity questionnaire: RELIG and associated classification. Gender is self-described, not sex at birth.</p>
      <p class="credit">${esc(data.reuse.disclaimer)}
      <a href="${esc(data.reuse.termsUrl)}">Pew Terms of Use</a>. ${esc(demographics.reuseLimits)}</p>`,
      )}`
      }`;
  }
  function renderStatic(data) {
    const sources = new Map(),
      caveats = new Map();
    function staticSources(record) {
      const { row, path, caveat, ...source } = sourceFor(data, record);
      const key = JSON.stringify({ ...source, caveat });
      if (!sources.has(key)) sources.set(key, { id: sources.size + 1, source, caveat, rows: new Map() });
      const { id, rows } = sources.get(key);
      rows.set(
        record.id,
        `<li>${rowLocator({ row, path })}${record.sourceLabel && record.sourceLabel !== row ? `; published as ${esc(record.sourceLabel)}` : ''}</li>`,
      );
      if (caveat && !caveats.has(caveat)) caveats.set(caveat, caveats.size + 1);
      return `&nbsp;<a class="citation-marker" href="#src${id}" aria-labelledby="sn${id}">[${id}]</a>`;
    }
    function nested(state) {
      const panel = panelFor(data, state);
      if (!panel) return '';
      return `<section id="static-${state.view}-${state.group}" class="static-panel">
        <h3>${esc(data.records[state.group].label)} &mdash; ${panel.coverage === 'selected' ? 'Published detail' : 'Affiliations'}</h3>
        <p class="coverage">${panel.coverage === 'selected' ? 'Selected detail, not every group. ' : ''}<a href="#static-${panel.coverage === 'selected' ? 'selected' : 'complete'}">Coverage and rounding</a>.
        Hierarchy: ${link(data.sources[panel.sourceId])}; ${esc(panel.locator)}.</p>
        <ol class="estimate-list">${panel.children
          .map(
            (id) => `<li>${row(data, state, id, true, staticSources)}
        ${panelFor(data, { ...state, group: id }) ? `<details class="nested-detail"><summary>Explore ${esc(data.records[id].label)} &mdash; published children</summary>${nested({ ...state, group: id })}</details>` : ''}</li>`,
          )
          .join('')}</ol></section>`;
    }
    const panels =
      Object.keys(data.lenses)
        .map(
          (
            view,
          ) => `<section aria-labelledby="static-${view}-title"><h2 id="static-${view}-title">${esc(data.lenses[view].label)}</h2>
      ${nested({ view, group: 'us-adults', format: 'list' })}</section>`,
        )
        .join('') +
      `<section id="static-attendance" aria-labelledby="static-attendance-heading">${renderAttendance(data, 'list', true, staticSources)}</section>` +
      `<section id="static-demographics"><h2>Affiliations within demographic populations</h2>
      <p>One published population at a time; no combined filters or inferred denominations.</p>
      ${data.demographics.populations
        .map(
          (population) => `<details id="static-demographics-${population.id}">
      <summary>${esc(data.demographics.dimensions.find((row) => row.id === population.dimension).label)}: ${esc(population.label)}</summary>
      ${renderDemographics(data, { population: population.id, format: 'list' }, true, staticSources)}</details>`,
        )
        .join('')}</section>`;
    return `${panels}<section id="static-notes"><h2>Comparison notes</h2>
      <p id="static-selected">${partial}</p><p id="static-complete">${complete.replace(' No residual is inferred.', '')}</p>
      <p>Affiliation values are shares of U.S. adults, not membership rolls or children.
      Upper thresholds are not zero estimates. Each numbered link gives the publisher, date, exact table and row locators, column and caveats.
      <a href="#methodology">Methods, classification, precision and reuse</a>.</p>
      <section id="static-demographic-notes"><h3>Demographic definitions</h3>
      <p>${esc(data.demographics.caveat)}</p>
      ${data.demographics.dimensions
        .map(
          (dimension) => `<p><strong>${esc(dimension.label)}</strong>: ${esc(dimension.definition)}
      ${esc(dimension.instrumentLocator)}</p>`,
        )
        .join('')}
      <p>${link(data.demographics.questionnaire)}. Religious identity questionnaire: RELIG and associated classification.
      Gender is self-described, not sex at birth.</p></section>
      <h3>Source locators</h3>
      ${[...sources.values()]
        .map(
          ({
            id,
            source,
            caveat,
            rows,
          }) => `<p id="src${id}" tabindex="-1"><span class="visually-hidden" id="sn${id}">Source ${id}: ${esc(source.publisher)}</span><strong>[${id}]</strong>
      ${esc(source.publisher)} (${esc(source.publicationDate)}), ${link(source)}.
      ${esc(source.locator)}; column: ${esc(source.column)}.${caveat ? ` <a href="#static-caveat-${caveats.get(caveat)}">Caveat ${caveats.get(caveat)}</a>.` : ''}</p><ul>${[...rows.values()].join('')}</ul>`,
        )
        .join('')}
      ${[...caveats].map(([text, id]) => `<p id="static-caveat-${id}"><strong>Caveat ${id}</strong>: ${esc(text)}</p>`).join('')}
      </section>`;
  }
  return {
    esc,
    sourceFor,
    normalize,
    readURL,
    query,
    ancestors,
    panelFor,
    renderView,
    renderStatic,
    context,
  };
});
