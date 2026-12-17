/* Graph selection is independent of SVG rendering so a future renderer can reuse it. */
(async () => {
  'use strict';
  const data = window.CHURCHTREE_DATA,
    $ = (id) => document.getElementById(id);
  try {
    const { release } = window.ContentClient.getConfig();
    if (!data?.presentation || release !== data.release)
      throw new Error('Unable to load graph data. Check your connection and rebuild data/data.js.');
  } catch (error) {
    $('graph').textContent = error.message;
    return;
  }
  // Limit the Church History view while keeping the full catalog available to other views.
  const excludedIds = new Set(['church-of-jesus-christ-of-latter-day-saints', 'jehovahs-witnesses']);
  const visibleNodes = data.nodes.filter((n) => !excludedIds.has(n.id));
  const nodes = new Map(visibleNodes.map((n) => [n.id, n]));
  const d = {
    ...data,
    nodes: visibleNodes,
    edges: data.edges.filter((e) => nodes.has(e.from_id) && nodes.has(e.to_id)),
  };
  const families = [...new Set(d.nodes.map((n) => n.tradition_family || 'Other'))].sort();
  let level = 0,
    family = '',
    selected = null,
    focus = null,
    layout = 'timeline',
    period = null,
    lastTimeline = 'timeline';
  let graphControl = null,
    graphViewKey = '';
  const { escNullable: esc } = window.HTMLEscape;
  const { lifespan } = window.ChurchDetailsHtml({ sources: [], citations: [], esc });
  const label = (n) => n.short_label || n.name;
  const fullName = (n) => n.name;
  const relationshipTypes = new Map([
    ['origin', 'Formation'],
    ['split', 'Split'],
    ['merge', 'Merger'],
    ['continuation', 'Institutional continuation'],
    ['influence', 'Influence (not institutional succession)'],
  ]);
  const relationshipType = (edge) => relationshipTypes.get(edge.type) || 'Historical relationship';
  const { relationships } = data.presentation;
  function evidenceDate(edge) {
    const info = relationships[edge.id];
    if (info?.dateBasis === 'target-start') return `Claim undated; ${edge.year} dates the target’s beginning`;
    if (info?.approximate) return `About ${edge.year}`;
    if (info?.endYear) return `${edge.year}–${info.endYear}`;
    return edge.year ?? 'Date unknown';
  }
  const isActive = (n) => !n.aggregate && n.current_status === 'active';
  const graph = $('graph');
  const graphSize = () => graph.clientWidth + 'x' + graph.clientHeight;
  let resizeTimer, previousSize;
  function rememberRenderedSize() {
    // View changes already draw at the new size; a queued resize would discard that drawing.
    clearTimeout(resizeTimer);
    previousSize = graphSize();
  }
  const timeline = window.createChurchTimeline({
    graph,
    data: d,
    nodes,
    families,
    label,
    isActive,
    relationshipType,
    scopeNodes,
    showNode,
    showEdge,
    showGroup: showTimelineGroup,
    getView: () => ({
      layout,
      period,
      scope: focus ? fullName(nodes.get(selected)) + ' ? ancestry' : family || 'All branches',
      compact: mobile.matches,
      unfiltered: !family && !focus,
    }),
    onReady: render,
  });
  families.forEach((f) => {
    const o = document.createElement('option');
    o.value = f;
    o.textContent = f;
    $('branch').append(o);
  });
  function ancestors(id) {
    const seen = new Set([id]),
      todo = [id];
    while (todo.length) {
      const next = todo.pop();
      d.edges
        .filter((e) => e.to_id === next)
        .forEach((e) => {
          if (!seen.has(e.from_id)) {
            seen.add(e.from_id);
            todo.push(e.from_id);
          }
        });
    }
    return seen;
  }
  function scopeNodes() {
    return d.nodes.filter((n) => (focus ? focus.has(n.id) : !family || (n.tradition_family || 'Other') === family));
  }
  function successors(n) {
    const ids = [
      ...new Set([
        ...(n.successor_ids || []),
        ...(n.end_year || ['merged', 'dissolved', 'inactive', 'defunct', 'historical'].includes(n.current_status)
          ? d.edges.filter((e) => e.from_id === n.id && ['merge', 'continuation'].includes(e.type)).map((e) => e.to_id)
          : []),
      ]),
    ].filter((id) => nodes.has(id));
    return ids.length
      ? '<h3>Continue to successors</h3>' +
          ids
            .map(
              (id) =>
                '<button class="relationship successor" data-successor="' +
                esc(id) +
                '">' +
                esc(nodes.get(id).name) +
                ' →</button>',
            )
            .join('')
      : '';
  }
  let detailRequest;
  let detailGeneration = 0;
  let openedDetailGeneration = 0;
  function beginDetails() {
    detailRequest?.abort();
    detailRequest = new AbortController();
    detailGeneration++;
    return detailRequest;
  }
  async function getDetails(kind, id, request) {
    const response = await window.ContentClient.fetchContent(
      `${kind}/${encodeURIComponent(id)}`,
      'Unable to load details.',
      { signal: request.signal },
    );
    const result = await response.json();
    if (result.record?.id !== id || !Array.isArray(result.sources) || !Array.isArray(result.citations))
      throw new Error('Invalid detail response.');
    return result;
  }
  function detailFailure(error, retry) {
    if (error.name === 'AbortError') return;
    $('details').replaceChildren();
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = error.message || 'Unable to load details.';
    const button = document.createElement('button');
    button.textContent = 'Retry';
    button.onclick = retry;
    $('details').append(message, button);
  }
  async function showNode(id) {
    const request = beginDetails();
    const initial = nodes.get(id);
    selected = id;
    $('details').innerHTML =
      `<span class="badge">Historical body</span><h2>${esc(initial.name)}</h2><p role="status">Loading details…</p>`;
    document.querySelectorAll('.node').forEach((el) => el.classList.toggle('selected', el.dataset.id === id));
    let response;
    try {
      response = await getDetails('nodes', id, request);
    } catch (error) {
      if (!request.signal.aborted) detailFailure(error, () => showNode(id));
      return;
    }
    if (request.signal.aborted) return;
    const n = response.record;
    const { evidence, markers, list, milestones, people, reading, documents } = window.ChurchDetailsHtml({
      ...response,
      esc,
    });
    const refs = n.profile_citations || {};
    const relationships = d.edges.filter((e) => e.from_id === id || e.to_id === id);
    $('details').innerHTML =
      `<span class="badge">${esc(n.kind || 'Historical body')} · ${esc(lifespan(n))}</span><h2>${esc(n.name)}</h2><p>${esc(n.summary || n.notes || 'A detailed summary has not yet been recorded.')}${markers(refs.summary || n.citations)}</p><button id="ancestry">Trace ancestry</button><h3>Identity</h3><p>${[n.tradition_family, n.region, n.ecclesial_orientation, n.current_status].filter(Boolean).map(esc).join(' · ')}</p><h3>Why it formed</h3><p>${esc(n.formation_narrative || 'The causes and circumstances of formation have not yet been fully documented.')}${markers(refs.formation_narrative)}</p><h3>What happened to it</h3><p>${esc(n.ending_narrative || (n.current_status === 'active' ? 'Recorded as active. Its later development has not yet been fully documented.' : 'Its ending or continuation has not yet been fully documented.'))}${markers(refs.ending_narrative)}</p>${successors(n)}${list('Core beliefs', n.core_beliefs, refs.core_beliefs)}${list('Distinctives', n.distinctives, refs.distinctives)}${milestones(n.key_dates, refs.key_dates)}${people(n.key_figures)}${documents(n.key_documents)}${reading(n.further_reading)}<h3>Scale</h3><p>${esc(n.size_estimate || 'Not recorded')}${markers(refs.size_estimate)}</p><h3>Relationships</h3><div id="relationships"></div><h3>Evidence</h3>${evidence()}`;
    $('details')
      .querySelectorAll('[data-successor]')
      .forEach((b) => (b.onclick = () => openNode(b.dataset.successor)));
    $('ancestry').onclick = () => {
      focus = ancestors(id);
      family = '';
      period = null;
      layout = 'lineage';
      level = 2;
      render();
      if (detailsDialog.open) detailsDialog.close();
    };
    relationships.forEach((e) => {
      const b = document.createElement('button');
      b.className = 'relationship';
      b.textContent = `${fullName(nodes.get(e.from_id))} → ${fullName(nodes.get(e.to_id))} · ${relationshipType(e)} · ${e.year ?? 'Date unknown'}`;
      b.onclick = () => showEdge(e);
      $('relationships').append(b);
    });
    $('details').scrollTop = 0;
    document.querySelectorAll('.node').forEach((el) => el.classList.toggle('selected', el.dataset.id === id));
  }
  async function showEdge(entry) {
    const request = beginDetails();
    $('details').innerHTML =
      `<span class="badge">Historical relationship</span><h2>${esc(entry.name || 'Historical relationship')}</h2><p role="status">Loading details…</p>`;
    let response;
    try {
      response = await getDetails('edges', entry.id, request);
    } catch (error) {
      if (!request.signal.aborted) detailFailure(error, () => showEdge(entry));
      return;
    }
    if (request.signal.aborted) return;
    const e = response.record;
    const { evidence, markers, list, milestones, people } = window.ChurchDetailsHtml({ ...response, esc });
    $('details').innerHTML =
      `<span class="badge">${esc(relationships[e.id]?.unverified ? 'Unverified relationship' : relationshipType(e))} · ${esc(evidenceDate(e))}</span><h2>${esc(e.name || 'Historical relationship')}</h2><p>${esc(nodes.get(e.from_id)?.name)} → ${esc(nodes.get(e.to_id)?.name)}</p><p>${esc(e.narrative || e.description || 'Narrative not recorded.')}${markers(e.citations)}</p>${list('Reasons and drivers', [...new Set([...(e.reasons || []), ...(e.causes || [])])])}${milestones(e.key_dates)}${people(e.key_figures)}<h3>Evidence</h3>${evidence()}`;
    if (timeline.control?.presentation() === 'relationships') {
      const reveal = document.createElement('button');
      reveal.textContent = 'Reveal on timeline';
      reveal.onclick = () => {
        if (detailsDialog.open) {
          detailsDialog.addEventListener('close', () => timeline.control?.revealEdge(e.id), { once: true });
          detailsDialog.close();
        } else timeline.control?.revealEdge(e.id);
      };
      $('details').querySelector('h2').after(reveal);
    }
    $('details').scrollTop = 0;
  }
  function showTimelineGroup(title, members) {
    beginDetails();
    $('details').innerHTML =
      `<span class="badge">Historical group</span><h2>${esc(title)}</h2><p>A display group of ${members.length} recorded entries, not a separate denomination.</p><h3>Included entries</h3><div id="group-members"></div>`;
    groupMemberButtons(members, showNode);
    $('details').scrollTop = 0;
  }
  function openNode(id) {
    if (!family && !focus && layout === 'lineage') layout = lastTimeline;
    selected = id;
    period = null;
    family = nodes.get(id).tradition_family || 'Other';
    focus = null;
    level = 2;
    render();
    showNode(id);
    timeline.control?.reveal?.(id);
    requestAnimationFrame(() =>
      document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', inline: 'center' }),
    );
  }
  function groupDetails(n) {
    beginDetails();
    $('details').innerHTML =
      `<span class="badge">Collapsed historical group</span><h2>${esc(n.name)}</h2><p>A display group of ${n.members.length} recorded entries, not a separate denomination.</p><button id="expand-group">Expand group</button><h3>Included entries</h3><div id="group-members"></div>`;
    $('expand-group').onclick = () => {
      if (detailsDialog.open) detailsDialog.close();
      level = 2;
      render();
      document
        .querySelector(`[data-id="${CSS.escape(n.members[0])}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center' });
    };
    groupMemberButtons(n.members, openNode);
  }
  function groupMemberButtons(members, select) {
    members.forEach((id) => {
      const b = document.createElement('button');
      b.className = 'relationship';
      b.textContent = nodes.get(id).name;
      b.dataset.id = id;
      b.onclick = () => select(id);
      $('group-members').append(b);
    });
  }
  function scopeIntroduction() {
    beginDetails();
    const title = family || 'Church history';
    $('details').innerHTML =
      '<span class="badge">Explore this scope</span><h2>' +
      esc(title) +
      '</h2><p>Select a node or connection to read its history.</p>';
  }
  const mobile = matchMedia('(max-width: 1099px)');
  const detailsPanel = $('details'),
    detailsDialog = $('mobile-details');
  const detailsButton = $('mobile-open-details');
  function setDesktopDetails(open) {
    detailsPanel.hidden = !open;
    $('splitter').hidden = !open;
    document.querySelector('main').classList.toggle('details-collapsed', !open);
    detailsButton.setAttribute('aria-expanded', String(open));
  }
  function syncDetailLayout() {
    if (mobile.matches) {
      setDesktopDetails(false);
      detailsPanel.hidden = false;
      $('mobile-details-body').append(detailsPanel);
      detailsButton.removeAttribute('aria-expanded');
      detailsButton.setAttribute('aria-controls', detailsDialog.id);
      detailsButton.setAttribute('aria-haspopup', 'dialog');
    } else {
      if (detailsDialog.open) detailsDialog.close();
      document.querySelector('main').append(detailsPanel);
      setDesktopDetails(true);
      detailsButton.setAttribute('aria-controls', detailsPanel.id);
      detailsButton.removeAttribute('aria-haspopup');
    }
  }
  function openDetails() {
    if (mobile.matches) {
      if (!detailsDialog.open) detailsDialog.showModal();
    } else if (detailsPanel.hidden) {
      setDesktopDetails(true);
    }
  }
  detailsButton.onclick = () => {
    if (!mobile.matches && !detailsPanel.hidden) {
      setDesktopDetails(false);
      timeline.control?.clearSelection?.();
    } else openDetails();
  };
  $('mobile-close-details').onclick = () => detailsDialog.close();
  detailsDialog.addEventListener('close', () => {
    timeline.control?.clearSelection?.(true);
    const graph = $('graph');
    if (!graph.classList.contains('graphiti-host') || !graph.contains(document.activeElement))
      detailsButton.focus({ preventScroll: true });
  });
  new MutationObserver(() => {
    if (
      detailsPanel.querySelector('.badge')?.textContent !== 'Explore this scope' &&
      openedDetailGeneration !== detailGeneration
    ) {
      openedDetailGeneration = detailGeneration;
      openDetails();
    }
  }).observe(detailsPanel, { childList: true });

  const searchPanel = $('search-form');
  const filtersPanel = $('view-settings');
  const searchButton = $('mobile-search-toggle');
  const filtersButton = $('mobile-settings-toggle');
  const rangeButton = $('mobile-range-toggle');
  const { search, clear: clearSearch } = window.ChurchExplorerSearch({
    panel: searchPanel,
    nodes,
    label,
    onSelect(id) {
      closeSearch(true);
      openNode(id);
    },
  });
  function showPanel(panel, button, open) {
    if (open) timeline.closeLists();
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  function closeSearch(restoreFocus = false) {
    clearSearch();
    showPanel(searchPanel, searchButton, false);
    if (restoreFocus) searchButton.focus({ preventScroll: true });
  }
  searchButton.onclick = () => {
    if (!searchPanel.hidden) closeSearch(true);
    else {
      showPanel(filtersPanel, filtersButton, false);
      showPanel(searchPanel, searchButton, true);
      $('search').focus({ preventScroll: true });
      search();
    }
  };
  $('mobile-close-search').onclick = () => closeSearch(true);
  filtersButton.onclick = () => {
    closeSearch();
    const open = filtersPanel.hidden;
    showPanel(filtersPanel, filtersButton, open);
    if (open) $('branch').focus({ preventScroll: true });
  };
  const explorerHeader = document.querySelector('.explorer-header');
  document.addEventListener('pointerdown', (event) => {
    if (explorerHeader.contains(event.target)) return;
    if (!searchPanel.hidden) closeSearch(searchPanel.contains(document.activeElement));
    if (!filtersPanel.hidden) {
      if (filtersPanel.contains(document.activeElement)) filtersButton.focus({ preventScroll: true });
      showPanel(filtersPanel, filtersButton, false);
    }
  });
  explorerHeader.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!searchPanel.hidden) closeSearch(true);
    else if (!filtersPanel.hidden) {
      showPanel(filtersPanel, filtersButton, false);
      filtersButton.focus({ preventScroll: true });
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  rangeButton.onclick = () => {
    const expanded = filtersPanel.classList.toggle('dates-open');
    rangeButton.setAttribute('aria-expanded', String(expanded));
  };
  syncDetailLayout();
  mobile.addEventListener('change', () => {
    syncDetailLayout();
    if (!$('graph').classList.contains('graphiti-host')) render();
    else timeline.sync();
  });
  function showConnection(e) {
    if (e.originals.length === 1 && !e.context) {
      showEdge(e.originals[0]);
      return;
    }
    beginDetails();
    $('details').innerHTML =
      `<span class="badge">${e.context ? 'Origin context' : 'Grouped relationships'}</span><h2>${e.originals.length} recorded connection${e.originals.length === 1 ? '' : 's'}</h2><p>${e.context ? 'Intermediate ancestors are collapsed. This does not assert a direct split.' : 'This line combines these recorded relationships.'}</p><div id="connection-list"></div>`;
    e.originals.forEach((original) => {
      const b = document.createElement('button');
      b.className = 'relationship';
      b.textContent = original.context
        ? 'Show collapsed ancestry path'
        : `${original.name || original.type} · ${original.year || '?'}`;
      b.onclick = () => {
        if (original.context) {
          $('details').innerHTML =
            '<h2>Collapsed lineage path</h2>' +
            original.path
              .map((id) => {
                const item = d.edges.find((e) => e.id === id);
                return `<p>${esc(nodes.get(item.from_id).name)} → ${esc(nodes.get(item.to_id).name)} · ${esc(item.year)}</p>`;
              })
              .join('');
        } else showEdge(original);
      };
      $('connection-list').append(b);
    });
  }
  function openLineageEntry(n) {
    if (n.family) {
      family = n.family;
      focus = null;
      selected = null;
      level = 2;
      period = null;
      layout = lastTimeline;
      scopeIntroduction();
      render();
    } else if (n.aggregate) groupDetails(n);
    else showNode(n.id);
  }
  function render() {
    const nextGraphKey = layout + ':' + level + ':' + family + ':' + (focus || '');
    const graphScale = nextGraphKey === graphViewKey ? graphControl?.snapshot().scale || 1 : 1;
    graphControl?.destroy();
    graphControl = null;
    window.CHURCHTREE_GRAPH = null;
    graphViewKey = nextGraphKey;
    document.body.classList.toggle('major-overview', layout === 'lineage' && level === 0);
    document.body.classList.toggle('timeline-layout', layout !== 'lineage');
    $('mobile-range-toggle').hidden = layout === 'lineage';
    $('reset').hidden = false;
    $('level').hidden = false;
    $('branch').value = family;
    $('layout').value = layout === 'lineage' ? 'lineage' : 'timeline';
    $('orientation-vertical').setAttribute('aria-pressed', String(layout === 'timeline'));
    $('orientation-horizontal').setAttribute('aria-pressed', String(layout === 'horizontal'));
    $('period').hidden = layout !== 'timeline' || level === 0;
    $('level').textContent = ['1 · Major branches', '2 · Historical groups', '3 · Denominations'][level];
    $('zoom-out').disabled = level === 0;
    $('zoom-in').disabled = level === 2;
    $('clear-focus').hidden = !focus;
    timeline.reset();
    if (layout === 'timeline' || layout === 'horizontal') {
      timeline.render();
      rememberRenderedSize();
      graph.removeAttribute('aria-busy');
      return;
    }
    timeline.sync();
    $('scope-title').removeAttribute('aria-label');
    $('scope-title').removeAttribute('title');
    let scoped = [];
    if (level === 0) {
      $('scope-title').textContent = 'Major branches';
      $('scope-note').textContent = 'Connections summarize recorded relationships. Spacing is not elapsed time.';
    } else {
      if (!family && !focus) family = 'Presbyterian';
      $('branch').value = family;
      scoped = scopeNodes();
    }
    const { entries, edges } = window.compactLineageScope({
      data: d,
      level,
      families,
      scoped,
      ancestors,
      groups: window.CHURCHTREE_GROUPS,
    });
    if (level) {
      $('scope-title').textContent = (focus ? `${label(nodes.get(selected))} · ancestry` : family) + ' · lineage';
      $('scope-note').textContent =
        'Chronological order; spacing is not elapsed time. Dashed nodes are earlier origins.';
      $('count').textContent = `${scoped.length} of ${scoped.length} records · ${entries.length} visible nodes`;
    }
    graphControl = window.renderCompactLineage({
      container: graph,
      entries,
      edges,
      overview: level === 0,
      selected,
      scale: graphScale,
      presentation: { isActive, label },
      onNode: openLineageEntry,
      onConnection: showConnection,
      onRetry: () => {
        // A failed module import can remain cached until the document reloads.
        history.replaceState(
          { ...history.state, lineageRetry: { level, family, selected, focused: Boolean(focus), lastTimeline } },
          '',
        );
        location.reload();
      },
      onLayout: ({ edges: shown }) => {
        if (level === 0) $('count').textContent = `${entries.length} branches · ${shown.length} connections`;
      },
    });
    window.CHURCHTREE_GRAPH = graphControl;
    rememberRenderedSize();
  }
  $('zoom-in').onclick = () => {
    if (timeline.control) {
      timeline.control.step(1.7);
      return;
    }
    if (level < 2) {
      level++;
      render();
    }
  };
  $('zoom-out').onclick = () => {
    if (timeline.control) {
      timeline.control.step(1 / 1.7);
      return;
    }
    if (level > 0) {
      level--;
      if (!level) {
        focus = null;
        family = '';
      }
      render();
    }
  };
  $('branch').onchange = () => {
    period = null;
    const fromAll = !family && !focus;
    family = $('branch').value;
    if (fromAll && family && layout === 'lineage') layout = lastTimeline;
    focus = null;
    selected = null;
    level = family ? 2 : 0;
    scopeIntroduction();
    render();
  };
  $('reset').onclick = () => {
    graphViewKey = '';
    if (timeline.control) {
      period = null;
      timeline.control.reset();
      return;
    }
    family = '';
    level = 0;
    focus = null;
    selected = null;
    $('search').value = '';
    search();
    scopeIntroduction();
    render();
  };
  $('layout').onchange = () => {
    layout = $('layout').value === 'lineage' ? 'lineage' : lastTimeline;
    if (layout === 'timeline' || layout === 'horizontal') lastTimeline = layout;
    if (layout === 'timeline' || layout === 'horizontal') level = 2;
    period = null;
    render();
  };
  function changeOrientation(next) {
    if (layout === next) return;
    period = timeline.control?.snapshot().domain || period;
    layout = next;
    lastTimeline = next;
    level = 2;
    render();
  }
  $('orientation-vertical').onclick = () => changeOrientation('timeline');
  $('orientation-horizontal').onclick = () => changeOrientation('horizontal');
  $('apply-period').onclick = () => {
    const a = Number($('year-from').value),
      b = Number($('year-to').value);
    if (
      $('year-from').value !== '' &&
      $('year-to').value !== '' &&
      Number.isInteger(a) &&
      Number.isInteger(b) &&
      a < b
    ) {
      if (a < 1 || b > 9998) {
        $('period-error').textContent = 'Enter years from 1 through 9998.';
        return;
      }
      $('period-error').textContent = '';
      period = [a, b];
      render();
    } else $('period-error').textContent = 'Enter whole years, with the start earlier than the end.';
  };
  $('clear-focus').onclick = () => {
    focus = null;
    family = nodes.get(selected)?.tradition_family || 'Presbyterian';
    render();
  };
  const splitter = $('splitter');
  function resizeDetails(width) {
    const bounded = Math.max(300, Math.min(innerWidth * 0.55, width));
    document.documentElement.style.setProperty('--details-width', bounded + 'px');
    splitter.setAttribute('aria-valuenow', Math.round(bounded));
    splitter.setAttribute('aria-valuemin', '300');
    splitter.setAttribute('aria-valuemax', Math.round(innerWidth * 0.55));
    splitter.setAttribute('aria-valuetext', Math.round(bounded) + ' pixels for the reading panel');
  }
  let dragging = false;
  splitter.onpointerdown = (e) => {
    dragging = true;
    splitter.setPointerCapture(e.pointerId);
  };
  splitter.onpointermove = (e) => {
    if (dragging) resizeDetails(innerWidth - e.clientX);
  };
  splitter.onpointerup = () => (dragging = false);
  splitter.onpointercancel = () => (dragging = false);
  splitter.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const w = $('details').getBoundingClientRect().width;
      resizeDetails(w + (e.key === 'ArrowLeft' ? 30 : -30));
    }
  };
  splitter.setAttribute('aria-valuenow', Math.round($('details').getBoundingClientRect().width));
  splitter.setAttribute('aria-valuemin', '300');
  splitter.setAttribute('aria-valuemax', Math.round(innerWidth * 0.55));
  if (history.state?.lineageRetry) {
    const { lineageRetry, ...state } = history.state;
    history.replaceState(state, '');
    ({ level, family, selected, lastTimeline } = lineageRetry);
    focus = lineageRetry.focused && nodes.has(selected) ? ancestors(selected) : null;
    layout = 'lineage';
  }
  render();
  new ResizeObserver(() => {
    const size = graphSize();
    if (size === previousSize) return;
    previousSize = size;
    clearTimeout(resizeTimer);
    if (graph.classList.contains('graphiti-host')) {
      timeline.control?.resize();
      graph.removeAttribute('aria-busy');
      return;
    }
    graph.setAttribute('aria-busy', 'true');
    resizeTimer = setTimeout(() => {
      if (graph.classList.contains('graphiti-host')) {
        graph.removeAttribute('aria-busy');
        return;
      }
      const left = graph.scrollLeft,
        top = graph.scrollTop;
      if (timeline.control && layout !== 'horizontal') period = timeline.control.snapshot().domain;
      render();
      graph.scrollLeft = left;
      graph.scrollTop = top;
      graph.setAttribute('aria-busy', 'false');
    }, 100);
  }).observe(graph);
  await timeline.initialize();
})();
