const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { loadData, getChildren, getAncestors, presentation } = require('./data.cjs');
const { publicData } = require('./build.cjs');
const view = require('./view.js');
const internal = loadData(),
  data = publicData(internal);
const root = path.resolve(__dirname, '../..');

test('source references preserve every citation and save at least 25 KB without record metadata copies', () => {
  const expanded = structuredClone(data);
  const check = (record, expected, target) => {
    for (const field of ['title', 'publisher', 'publicationDate', 'url', 'locator', 'column', 'caveat']) {
      assert(!Object.hasOwn(record.source, field), `${record.id}: shared ${field}`);
    }
    const resolved = view.sourceFor(data, record);
    for (const [field, value] of Object.entries(expected))
      assert.deepEqual(resolved[field], value, `${record.id}: ${field}`);
    target.source = resolved;
  };
  for (const record of Object.values(data.records)) {
    const original = presentation(internal, record.id).source;
    const { title, publisher, publicationDate, url, locator, column, row, path, caveat } = original;
    check(
      record,
      { title, publisher, publicationDate, url, locator, column, row, path, caveat },
      expanded.records[record.id],
    );
  }
  data.attendance.records.forEach((record, index) => {
    const { title, publisher, publicationDate, url, locator, column, row, caveat } = presentation(
      internal,
      record.id,
    ).source;
    check(
      record,
      { title, publisher, publicationDate, url, locator, column, row, caveat },
      expanded.attendance.records[index],
    );
  });
  data.demographics.populations.forEach((population, index) => {
    const original = internal.demographics.populations.find((row) => row.id === population.id);
    const source = internal.demographics.sources.find((row) => row.id === original.sourceId);
    population.records.forEach((record, rowIndex) => {
      const estimate = original.estimates.find((row) => row.categoryId === record.id);
      const category = internal.demographics.categories.find((row) => row.id === record.id);
      check(
        record,
        {
          title: source.title,
          publisher: source.publisher,
          publicationDate: source.publicationDate,
          url: source.url,
          locator: original.locator,
          column: original.column,
          row: estimate.sourceRow || category.sourceRow,
        },
        expanded.demographics.populations[index].records[rowIndex],
      );
    });
  });
  delete expanded.sourceContexts;
  const saved = Buffer.byteLength(JSON.stringify(expanded)) - Buffer.byteLength(JSON.stringify(data));
  assert(saved >= 25000, `Saved ${saved} bytes`);
});

test('unknown source contexts fail explicitly instead of hiding missing citations', () => {
  const fixture = structuredClone(data);
  fixture.records.sbc.source.contextId = 'missing';
  assert.throws(
    () => view.renderView(fixture, { view: 'families', group: 'sbc', format: 'list' }),
    /Unknown citation context/,
  );
});

function assertNoPrivateInputs(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) assertNoPrivateInputs(file);
    else if (/\.(html|js|json|txt|css|svg|webmanifest)$/i.test(file)) {
      const privateField = fs
        .readFileSync(file, 'utf8')
        .match(/"(?:sha256|reviewStatus|sourcePanelId|checkedDate|reviewedCommit|panelId|research|held)"\s*:/);
      assert(!privateField, `Private input metadata must not be published: ${file}`);
    }
  }
}

test('the complete U.S. public artifact excludes internal inputs and review metadata', () => {
  assertNoPrivateInputs(path.resolve(root, process.env.CHURCHTREE_TEST_ROOT || 'dist', 'us-denominations'));
});

test('privacy inspection rejects an internal input copied under an arbitrary public name', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'main-branch-input-privacy-'));
  try {
    fs.writeFileSync(path.join(fixture, 'citation.json'), '{"url":"https://example.com/source","locator":"p. 10"}');
    assert.doesNotThrow(() => assertNoPrivateInputs(fixture));
    fs.copyFileSync(
      path.join(__dirname, '../../history/us-denominations/attendance.json'),
      path.join(fixture, 'arbitrary.json'),
    );
    assert.throws(() => assertNoPrivateInputs(fixture), /Private input metadata must not be published/);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('each panel preserves source ranking, national labels, locators and coverage', () => {
  for (const [lens, tree] of Object.entries(data.lenses)) {
    for (const panel of tree.panels) {
      assert.deepEqual(
        panel.children,
        getChildren(internal, lens, panel.parentId).map((row) => row.id),
      );
      assert.deepEqual(view.ancestors(data, lens, panel.parentId), getAncestors(internal, lens, panel.parentId));
      const html = view.renderView(data, { view: lens, group: panel.parentId, format: 'chart' });
      assert.match(html, /class="affiliation-graphiti"/);
      assert.match(html, /% of U.S. adults/);
      assert.match(html, /Fielded /);
      assert.match(html, /Pew Research Center has not reviewed or endorsed/);
      assert.match(html, /No residual is inferred/);
      if (panel.coverage === 'selected') assert.match(html, /Published detail covers selected reported affiliations/);
      const [chart, info] = html.split('<details class="info-detail">');
      assert(!chart.includes('class="row-source"'));
      assert.match(info, /Sources by estimate/);
      for (const id of panel.children) {
        const record = data.records[id];
        const source = view.sourceFor(data, record);
        const locator = source.path ? source.path.join(' > ') : source.row;
        assert(info.includes(`<li><strong>${view.esc(record.label)}</strong>: ${view.esc(locator)}.`));
        assert(info.includes(view.esc(source.url)));
        const markup = html.split(`data-record="${id}"`)[1].split('</li>')[0];
        assert.equal(markup.includes('class="row-target"'), Boolean(tree.panels.find((p) => p.parentId === id)));
      }
    }
  }
});

test('a leaf deep link retains the parent chart slot, but list mode omits it', () => {
  const html = view.renderView(data, { view: 'families', group: 'sbc', format: 'chart' });
  assert.match(html, /No finer breakdown is published\./);
  assert.match(html, /class="affiliation-graphiti"/);
  const list = view.renderView(data, { view: 'families', group: 'sbc', format: 'list' });
  assert(!list.includes('class="affiliation-graphiti"'));
  assert.match(
    html,
    /class="selected-estimate"[^]*?class="citation-marker"[^>]*aria-label="Source \d+: Pew Research Center"/,
    'Leaf cites the displayed estimate',
  );
  assert.match(
    html,
    /<details class="info-detail"[^]*Pew Research Center has not reviewed or endorsed/,
    'Disclaimer moves behind Info',
  );
  const info = html.split('<details class="info-detail"')[1].split('</details>')[0];
  assert.match(info, /Published denominator: 12% of U\.S\. adults/);
  assert(info.includes('American Baptist Churches USA'), 'Info cites the other estimates still drawn');
});

test('hatching does not attribute omitted threshold values to rounding', () => {
  const protestant = view.renderView(data, { view: 'families', group: 'protestant', format: 'chart' });
  assert.match(protestant, /Hatched: coverage not itemized as numeric estimates/);
  assert.match(protestant, /No slice:.*&lt;0\.3%/);
  const root = view.renderView(data, { view: 'families', group: 'us-adults', format: 'chart' });
  assert.match(root, /Hatched: rounding gap/);
});

test('missing and suppressed fixtures retain reasons, exact text and no fabricated bars', () => {
  for (const status of ['unavailable', 'suppressed']) {
    const fixture = structuredClone(data);
    Object.assign(fixture.records.pnbc, {
      status,
      valueText: status === 'unavailable' ? 'Unavailable' : 'Suppressed',
      barValue: null,
      reason: 'Not published for this scope',
    });
    const html = view.renderView(fixture, { view: 'families', group: 'baptist', format: 'chart' });
    const row = html.split('data-record="pnbc"')[1].split('</li>')[0];
    assert.match(row, /Not published for this scope; no slice/);
    assert(!row.includes('class="bar"'));
    assert(!html.includes('data-slice="pnbc"'));
  }
});

test('URL validation, identical-scope lens preservation and incompatible Protestant fallback', () => {
  const cases = [
    ['', 'families', 'us-adults', 'chart', false],
    ['?view=families&group=baptist', 'families', 'baptist', 'chart', false],
    ['?view=traditions&group=presbyterian-mainline&format=list', 'traditions', 'presbyterian-mainline', 'list', false],
    ['?view=traditions&group=baptist', 'traditions', 'protestant', 'chart', true],
    ['?view=families&group=mainline', 'families', 'protestant', 'chart', true],
    ['?view=traditions&group=pcusa', 'traditions', 'pcusa', 'chart', false],
    ['?view=bogus&group=bogus', 'families', 'us-adults', 'chart', true],
    ['?view=families&group=__proto__', 'families', 'us-adults', 'chart', true],
    ['?view=families&group=%3Cscript%3E', 'families', 'us-adults', 'chart', true],
    ['?group=baptist&group=christian', 'families', 'us-adults', 'chart', true],
    ['?view=traditions&view=families', 'families', 'us-adults', 'chart', true],
    ['?format=invalid&unknown=1', 'families', 'us-adults', 'chart', true],
    ['?view=attendance', 'attendance', null, 'chart', false],
    ['?view=attendance&format=list', 'attendance', null, 'list', false],
    ['?view=attendance&group=baptist', 'attendance', null, 'chart', true],
    ['?view=attendance&group=attendance-mainline', 'attendance', null, 'chart', true],
    ['?view=attendance&group=baptist&group=christian', 'attendance', null, 'chart', true],
    ['?view=attendance&format=list&format=chart', 'attendance', null, 'chart', true],
  ];
  for (const [search, lens, group, format, corrected] of cases) {
    assert.deepEqual(view.readURL(data, search), { state: { view: lens, group, format }, corrected });
  }
  for (const id of ['us-adults', 'christian', 'protestant', 'sbc', 'pcusa']) {
    assert.equal(view.normalize(data, { view: 'traditions', group: id }).group, id);
  }
});

test('attendance retains independent populations, provenance and table/chart/static equivalence', () => {
  assert.deepEqual(data.attendance.scale, [0, 100]);
  const chart = view.renderView(data, { view: 'attendance', group: null, format: 'chart' });
  const list = view.renderView(data, { view: 'attendance', group: null, format: 'list' });
  assert.equal(chart.replace('data-format="chart"', 'data-format="list"'), list);
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const staticTable = html.split('<section id="static-attendance"')[1].split('</section>')[0];
  const [values, sources] = chart.split('<details class="info-detail">');
  assert(!values.includes('class="row-source"'));
  assert.equal(sources.split('table 08-04 (attachment 199166)').length - 1, 1, 'Shared locator appears once');
  for (const record of data.attendance.records) {
    const display = presentation(internal, record.id);
    const source = view.sourceFor(data, record);
    assert.equal(source.row, display.source.row);
    assert.equal(source.locator, display.source.locator);
    assert(!Object.hasOwn(data.records, record.id));
    assert(sources.includes(`<li><strong>${view.esc(record.label)}</strong>: ${view.esc(source.row)}.`));
    for (const markup of [chart, list, html]) {
      assert(markup.includes(`data-attendance="${record.id}"`));
      assert(markup.includes(view.esc(source.row)));
      assert(markup.includes(view.esc(source.column)));
    }
    assert(chart.includes(`<strong>${view.esc(record.valueText)}</strong>`));
  }
  assert(!staticTable.includes('class="bar"'));
  for (const markup of [chart, list, html]) {
    assert.match(markup, /Adults in each religious group/);
    assert.match(markup, /table 08-04 \(attachment 199166\)/);
    assert.match(markup, /printed p. 165 \(PDF p. 166\)/);
    assert.match(markup, /ATTENDPERRLS/);
    assert.match(markup, /Printed p. 23 \(PDF p. 23\)/);
    assert.match(markup, /Fielded /);
    assert.match(markup, /not a margin for every subgroup/);
    assert.match(markup, /not directly comparable with/);
    assert.match(markup, /Pew Research Center has not reviewed or endorsed/);
  }
  for (const markup of [chart, list, staticTable]) {
    assert(!markup.includes(' of U.S. adults'));
    assert(!markup.includes('data-group='));
  }
  assert.deepEqual(view.ancestors(data, 'attendance', null), []);
  assert.equal(view.query({ view: 'attendance', group: null, format: 'list' }), '?view=attendance&format=list');
});

test('static nested content includes every lens occurrence and source/threshold/reuse context', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  for (const [lens, tree] of Object.entries(data.lenses)) {
    for (const panel of tree.panels) {
      assert(html.includes(`id="static-${lens}-${panel.parentId}"`));
    }
  }
  assert.match(html, /Main Branch&#39;s selection and presentation are independent/);
  assert.match(html, /Ordinary rounding does not explain/);
  assert.match(html, /No written permission has been obtained or claimed/);
  assert.match(html, /Appendix B alone supplies names and classification, not values/);
  assert.match(html, /religious identity questions and denomination coding/);
});

test('built HTML shares repeated notes, stays below 120 KB and preserves every static row locator', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert(Buffer.byteLength(html) < 120000, `HTML is ${Buffer.byteLength(html)} bytes`);
  const repeated = [
    data.reuse.disclaimer,
    ...data.reuse.notices,
    'No residual is inferred.',
    'Published detail covers selected reported affiliations, not an exhaustive inventory.',
    'Published estimates are independently rounded and need not add to the parent or to 100%.',
    'Fielded ',
    data.demographics.caveat,
    data.demographics.reuseLimits,
  ];
  for (const text of repeated) assert.equal(html.split(view.esc(text)).length - 1, 1, text);
  for (const text of [
    'has not reviewed or endorsed',
    'Select a slice or use Tab and Enter',
    'Fielded ',
    'need not add to the parent',
  ])
    assert(html.split(text).length - 1 <= 1, text);
  assert(
    !html.includes('<details class="row-source">'),
    'Static rows link to shared evidence rather than repeating disclosures',
  );
  assert.match(
    html,
    /id="interactive-view"[^>]*hidden><\/section>/,
    'JS renders the interactive view, not a second static copy',
  );
  function checkRow(markup, record) {
    const resolved = view.sourceFor(data, record);
    const target = markup.match(/href="#(src\d+)"/);
    assert(target, `Source link for ${record.id}`);
    const source = html.split(`id="${target[1]}"`)[1].split('</p>')[0];
    for (const value of ['url', 'publisher', 'publicationDate', 'locator', 'column']) {
      assert(source.includes(view.esc(resolved[value])), `${record.id}: ${value}`);
    }
    const locators = html.split(`id="${target[1]}"`)[1].split('</ul>')[0];
    assert(locators.includes(view.esc(resolved.path ? resolved.path.join(' > ') : resolved.row)), record.id);
    if (resolved.caveat) {
      const caveat = source.match(/href="#(static-caveat-\d+)"/);
      assert(caveat, `${record.id}: caveat link`);
      assert(html.split(`id="${caveat[1]}"`)[1].split('</p>')[0].includes(view.esc(resolved.caveat)));
    }
  }
  for (const [lens, tree] of Object.entries(data.lenses)) {
    for (const panel of tree.panels) {
      const section = html.split(`id="static-${lens}-${panel.parentId}"`)[1];
      for (const id of panel.children) {
        const row = section.split(`data-record="${id}"`)[1].split('</li>')[0];
        checkRow(row, data.records[id]);
      }
    }
  }
  for (const record of data.attendance.records) {
    checkRow(html.split(`data-attendance="${record.id}"`)[1].split('</tr>')[0], record);
  }
  for (const population of data.demographics.populations) {
    const section = html.split(`id="static-demographics-${population.id}"`)[1];
    for (const record of population.records) {
      checkRow(section.split(`data-demographic="${record.id}"`)[1].split('</tr>')[0], record);
    }
  }
});

test('shared static sources preserve distinct caveats on otherwise identical source metadata', () => {
  const fixture = structuredClone(data);
  fixture.sourceContexts.distinct = {
    ...fixture.sourceContexts[fixture.records.christian.source.contextId],
    caveat: 'Distinct population caveat.',
  };
  fixture.records.catholic.source = { ...fixture.records.christian.source, contextId: 'distinct' };
  const html = view.renderStatic(fixture);
  const row = html.split('data-record="catholic"')[1].split('</li>')[0];
  const sourceId = row.match(/href="#(src\d+)"/)[1];
  const source = html.split(`id="${sourceId}"`)[1].split('</p>')[0];
  const caveatId = source.match(/href="#(static-caveat-\d+)"/)[1];
  assert(html.split(`id="${caveatId}"`)[1].split('</p>')[0].includes('Distinct population caveat.'));
});

test('demographics use independent subgroup denominators and source locators', () => {
  for (const population of data.demographics.populations) {
    const original = internal.demographics.populations.find((row) => row.id === population.id);
    assert.equal(population.denominatorId, original.id);
    assert.equal(population.denominatorLabel, original.denominatorLabel);
    const state = {
      view: 'demographics',
      group: null,
      dimension: population.dimension,
      population: population.id,
      format: 'chart',
    };
    const chart = view.renderView(data, state),
      list = view.renderView(data, { ...state, format: 'list' });
    assert.equal(chart.replace('data-format="chart"', 'data-format="list"'), list);
    assert.deepEqual(view.ancestors(data, 'demographics', null), []);
    assert.equal(view.panelFor(data, state), undefined);
    assert.match(chart, /within this population, not its share of a religion/);
    assert.match(chart, /Fixed scale: 0-100%/);
    assert.match(chart, /Fielded /);
    assert.match(chart, /No intersectional combinations/);
    assert.match(chart, /Pew Research Center has not reviewed or endorsed/);
    assert(!chart.includes('data-group=') && !chart.includes('Affiliation breadcrumb'));
    assert(chart.includes(view.esc(population.denominatorLabel)));
    for (const record of population.records) {
      const source = view.sourceFor(data, record);
      assert.equal(source.column, original.column);
      assert.equal(source.locator, original.locator);
      assert(chart.includes(`<strong>${view.esc(record.valueText)}</strong>`));
      assert(chart.includes(view.esc(source.row)) && chart.includes(view.esc(source.url)));
    }
    const staticMarkup = view
      .renderStatic(data)
      .split(`id="static-demographics-${population.id}"`)[1]
      .split('</table>')[0];
    assert(!staticMarkup.includes('class="bar"'));
    assert(staticMarkup.includes(view.esc(population.denominatorLabel)));
  }
});

test('synthetic estimates render escaped values in evidence rows', () => {
  const fixture = structuredClone(data);
  const population = fixture.demographics.populations[0];
  Object.assign(population.records[0], { status: 'numeric', valueText: '25.0% <fixture>', barValue: 25 });
  Object.assign(population.records[1], { status: 'numeric', valueText: '50.0%', barValue: 50 });
  const markup = view.renderView(fixture, { view: 'demographics', population: population.id, format: 'chart' });
  assert(markup.includes('<strong>25.0% &lt;fixture&gt;</strong>'));
  assert(markup.includes('<strong>50.0%</strong>'));
  Object.assign(fixture.records.sbc, { status: 'numeric', valueText: '2.5% <fixture>', barValue: 2.5 });
  const pie = view.renderView(fixture, { view: 'families', group: 'baptist', format: 'chart' });
  assert(pie.includes('2.5% &lt;fixture&gt;'));
});

test('demographic URLs reject incompatible, duplicate, national and intersectional state', () => {
  const defaultState = {
    view: 'demographics',
    group: null,
    dimension: 'age',
    population: 'age-18-29',
    format: 'chart',
  };
  for (const search of [
    '?view=demographics&group=baptist',
    '?view=demographics&population=baptist',
    '?view=demographics&dimension=invalid',
    '?view=demographics&dimension=age&dimension=gender',
    '?view=demographics&population=age-18-29&population=women',
    '?view=demographics&age=18-29&gender=men',
  ])
    assert.deepEqual(view.readURL(data, search), { state: defaultState, corrected: true });
  const state = { ...defaultState, dimension: 'race-ethnicity', population: 'asian', format: 'list' };
  assert.deepEqual(view.readURL(data, view.query(state)), { state, corrected: false });
  assert.equal(view.query(state), '?view=demographics&dimension=race-ethnicity&population=asian&format=list');
  assert.deepEqual(view.readURL(data, '?view=demographics&dimension=gender&population=asian'), {
    state: { ...defaultState, dimension: 'gender', population: 'men' },
    corrected: true,
  });
  for (const target of ['attendance', 'families']) {
    const result = view.readURL(data, `?view=${target}&dimension=gender&population=men`);
    assert(result.corrected);
    assert(!Object.hasOwn(result.state, 'population'));
  }
});

test('demographic bounds and missing estimates preserve exact text without bars', () => {
  for (const [status, valueText, reason] of [
    ['threshold', '<1%', null],
    ['suppressed', 'Suppressed', 'Insufficient sample'],
    ['unavailable', 'Unavailable', 'Not published'],
  ]) {
    const fixture = structuredClone(data);
    Object.assign(fixture.demographics.populations[0].records[0], { status, valueText, reason, barValue: null });
    const markup = view.renderView(fixture, { view: 'demographics', population: 'age-18-29', format: 'chart' });
    const row = markup.split('data-demographic="christian"')[1].split('</tr>')[0];
    assert(!row.includes('class="bar"'));
    assert(row.includes(view.esc(valueText)));
    if (reason) assert(row.includes(reason));
  }
});
