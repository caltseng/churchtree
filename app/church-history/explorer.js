/* Graph selection is independent of SVG rendering so a future renderer can reuse it. */
(async () => {
  'use strict';
  const data = window.CHURCHTREE_DATA,
    $ = (id) => document.getElementById(id);
  try {
    const { release } = window.ContentClient.getConfig();
    if (!data?.presentation || !window.d3 || release !== data.release)
      throw new Error('Unable to load graph data or D3. Check your connection and rebuild data/data.js.');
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
    timelineControl = null,
    lastTimeline = 'timeline';
  let graphControl = null,
    graphViewKey = '';
  const { escNullable: esc } = window.HTMLEscape;
  const { lifespan } = window.ChurchDetailsHtml({ sources: [], citations: [], esc });
  const label = (n) => n.short_label || n.name;
  const fullName = (n) => n.name;
  const catholicId = 'catholic-church';
  const schismMarkers = new Set([catholicId, 'eastern-orthodox-tradition']);
  const timelineLabel = (n) => (schismMarkers.has(n.id) ? `${n.name} (${n.start_year} schism)` : n.name);
  const relationshipTypes = new Map([
    ['origin', 'Formation'],
    ['split', 'Split'],
    ['merge', 'Merger'],
    ['continuation', 'Institutional continuation'],
    ['influence', 'Influence (not institutional succession)'],
  ]);
  const relationshipType = (edge) => relationshipTypes.get(edge.type) || 'Historical relationship';
  const { bodies, relationships, periods, events = [] } = data.presentation;
  const relationshipPhrase = (edge) => relationships[edge.id]?.phrase;
  const shortName = (node) => bodies[node.id]?.shortLabel || label(node);
  const nameOf = (id) => shortName(nodes.get(id));
  const namesOf = (ids) => new Intl.ListFormat('en').format([...new Set(ids)].map(nameOf));
  function edgeGroupTitle(edges) {
    const [first] = edges;
    const phrase = relationshipPhrase(first);
    if (phrase && edges.every((edge) => edge.from_id === first.from_id && relationshipPhrase(edge) === phrase))
      return `${nameOf(first.from_id)} ${phrase} ${namesOf(edges.map((edge) => edge.to_id))}`;
    if (
      phrase === 'merged into' &&
      edges.every((edge) => edge.to_id === first.to_id && relationshipPhrase(edge) === phrase)
    )
      return `${namesOf(edges.map((edge) => edge.from_id))} merged into ${nameOf(first.to_id)}`;
    const sentence = phrase
      ? `${nameOf(first.from_id)} ${phrase} ${nameOf(first.to_id)}`
      : `${first.name || relationshipType(first)}: ${nameOf(first.from_id)} and ${nameOf(first.to_id)}`;
    return `${sentence}; ${edges.length - 1} more`;
  }
  function edgeDate(edge) {
    const info = relationships[edge.id];
    if (info?.dateBasis === 'target-start') return renderer.yearPoint(null);
    if (info?.approximate) return { kind: 'point', date: { ...renderer.yearDate(edge.year), approximate: true } };
    if (info?.endYear)
      return {
        kind: 'interval',
        start: renderer.yearDate(edge.year),
        end: { kind: 'known', date: renderer.yearDate(info.endYear) },
      };
    return renderer.yearPoint(edge.year);
  }
  function evidenceDate(edge) {
    const info = relationships[edge.id];
    if (info?.dateBasis === 'target-start') return `Claim undated; ${edge.year} dates the target’s beginning`;
    if (info?.approximate) return `About ${edge.year}`;
    if (info?.endYear) return `${edge.year}–${info.endYear}`;
    return edge.year ?? 'Date unknown';
  }
  const calendarEdgeType = (edge) => {
    if (relationships[edge.id]?.unverified) return 'Unverified relationship';
    if (edge.type === 'continuation') return 'Continuation';
    if (edge.type === 'influence') return 'Influence';
    return relationshipType(edge);
  };
  const isActive = (n) => !n.aggregate && n.current_status === 'active';
  const { searchParams } = new URL(location.href);
  let presentation = searchParams.get('presentation') === 'relationships' ? 'relationships' : 'calendar';
  const spatialMode = 'graphiti-3d';
  const initialMode = searchParams.get('timeline');
  const legacy = initialMode === 'legacy';
  const timelineStatus = $('timeline-status');
  const rendererSelect = $('timeline-renderer');
  const rollback2D = $('timeline-rollback-2d');
  const rollbackLegacy = $('timeline-rollback-legacy');
  const zoomControls = document.querySelector('.graph-tools .zoom');
  const graphStage = document.querySelector('.graph-stage');
  const graph = $('graph');
  const graphSize = () => graph.clientWidth + 'x' + graph.clientHeight;
  let resizeTimer, previousSize;
  function rememberRenderedSize() {
    // View changes already draw at the new size; a queued resize would discard that drawing.
    clearTimeout(resizeTimer);
    previousSize = graphSize();
  }
  let mount3D, spatialNote;
  let loading3D = false;
  let rendererRequest = 0;
  function timelineUnavailable(message) {
    timelineStatus.hidden = false;
    timelineStatus.textContent = message;
  }
  // Load the timeline renderer alongside setup so search, details and filters respond immediately.
  const rendererReady = window.loadTimelineRenderer(['timeline.js', 'horizontal-timeline.js'], { legacy });
  let renderer = null,
    graphiti = null;
  function rendererURL(mode) {
    const url = new URL(location.href);
    if (mode) url.searchParams.set('timeline', mode);
    else url.searchParams.delete('timeline');
    return url.href;
  }
  function syncTimelineMode() {
    const lineage = layout === 'lineage';
    const relationships = !lineage && !mount3D && timelineControl?.presentation?.() === 'relationships';
    const hideZoom = !lineage && (Boolean(mount3D) || relationships);
    if (hideZoom && zoomControls.contains(document.activeElement)) $('graph').focus({ preventScroll: true });
    zoomControls.hidden = hideZoom;
    const spatialStatus = $('timeline-spatial-status');
    $('timeline-renderers').hidden = lineage;
    $('orientation').hidden = lineage || Boolean(mount3D) || relationships;
    rendererSelect.disabled = !renderer;
    rendererSelect.value = loading3D || mount3D ? spatialMode : legacy || (renderer && !graphiti) ? 'legacy' : '';
    spatialStatus.hidden = lineage || !spatialNote;
    const note = $('timeline-spatial-note');
    if (note.textContent !== (spatialNote || '')) note.textContent = spatialNote || '';
    rollback2D.href = rendererURL('');
    rollbackLegacy.href = rendererURL('legacy');
    if (lineage) return;
    timeNavigation.hidden = !timelineControl || relationships;
    $('period').hidden = !timelineControl || relationships;
    $('mobile-range-toggle').hidden = relationships;
    $('reset').hidden = relationships;
    $('level').hidden = relationships;
    const scope = focus ? fullName(nodes.get(selected)) + ' · ancestry' : family || 'All branches';
    const title =
      scope +
      (mount3D
        ? ' · 3D timeline'
        : relationships
          ? ' · relationships'
          : layout === 'horizontal'
            ? ' · horizontal timeline'
            : ' · proportional timeline');
    $('scope-title').textContent = mobile.matches ? scope : title;
    $('scope-title').setAttribute('aria-label', title);
    $('scope-title').title = title;
    if ($('graph').classList.contains('graphiti-host'))
      $('scope-note').textContent = mount3D
        ? 'Drag to orbit. Pinch or scroll to zoom.'
        : relationships
          ? 'Choose a church or movement to see its recorded relationships.'
          : 'Drag to pan. Pinch or use +/− to zoom.';
  }
  function spatialUnavailable(error) {
    console.warn('Graphiti 3D unavailable; using Graphiti 2D', error);
    mount3D = null;
    loading3D = false;
    spatialNote = '3D is unavailable. Showing Graphiti 2D.';
    syncTimelineMode();
  }
  async function chooseRenderer(mode, updateURL = true) {
    if (mode === 'legacy' || !graphiti) {
      location.assign(rendererURL(mode));
      return;
    }
    const request = ++rendererRequest;
    if (updateURL) history.replaceState(history.state, '', rendererURL(mode));
    if (mode !== spatialMode) {
      mount3D = spatialNote = null;
      loading3D = false;
      timelineControl?.setSpatial?.(null);
      syncTimelineMode();
      return;
    }
    loading3D = true;
    spatialNote = 'Loading Graphiti 3D…';
    syncTimelineMode();
    try {
      const mount = await renderer.loadSpatial();
      if (request !== rendererRequest) return;
      mount3D = mount;
      loading3D = false;
      spatialNote = 'Graphiti 3D.';
      timelineControl?.setSpatial?.(mount);
      syncTimelineMode();
    } catch (error) {
      if (request === rendererRequest) spatialUnavailable(error);
    }
  }
  rendererSelect.onchange = () => chooseRenderer(rendererSelect.value);
  rollback2D.onclick = (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !graphiti) return;
    event.preventDefault();
    const hadFocus = rollback2D === document.activeElement;
    chooseRenderer('');
    if (hadFocus) $('mobile-settings-toggle').focus({ preventScroll: true });
  };
  const placementOf = (record) => {
    if (schismMarkers.has(record.id) || !Number.isInteger(record.start_year)) {
      return renderer.yearPoint(record.start_year);
    }
    const start = renderer.yearDate(record.start_year);
    if (Number.isInteger(record.end_year))
      return { kind: 'interval', start, end: { kind: 'known', date: renderer.yearDate(record.end_year) } };
    return { kind: 'interval', start, end: { kind: isActive(record) ? 'ongoing' : 'unknown' } };
  };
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
    const { evidence, list, people, reading, documents } = window.ChurchDetailsHtml({ ...response, esc });
    const relationships = d.edges.filter((e) => e.from_id === id || e.to_id === id);
    $('details').innerHTML =
      `<span class="badge">${esc(n.kind || 'Historical body')} · ${esc(lifespan(n))}</span><h2>${esc(n.name)}</h2><p>${esc(n.summary || n.notes || 'A detailed summary has not yet been recorded.')}</p><button id="ancestry">Trace ancestry</button><h3>Identity</h3><p>${[n.tradition_family, n.region, n.ecclesial_orientation, n.current_status].filter(Boolean).map(esc).join(' · ')}</p><h3>Why it formed</h3><p>${esc(n.formation_narrative || 'The causes and circumstances of formation have not yet been fully documented.')}</p><h3>What happened to it</h3><p>${esc(n.ending_narrative || (n.current_status === 'active' ? 'Recorded as active. Its later development has not yet been fully documented.' : 'Its ending or continuation has not yet been fully documented.'))}</p>${successors(n)}${list('Core beliefs', n.core_beliefs)}${list('Distinctives', n.distinctives)}${list(
        'Milestones',
        n.key_dates?.map((x) => `${x.year ?? '?'} — ${x.label}`),
      )}${people(n.key_figures)}${documents(n.key_documents)}${reading(n.further_reading)}<h3>Scale</h3><p>${esc(n.size_estimate || 'Not recorded')}</p><h3>Relationships</h3><div id="relationships"></div><h3>Evidence</h3>${evidence([...(n.citations || []), ...(n.key_dates || []).flatMap((x) => x.citations || [])])}`;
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
    const { evidence, list, people } = window.ChurchDetailsHtml({ ...response, esc });
    $('details').innerHTML =
      `<span class="badge">${esc(relationships[e.id]?.unverified ? 'Unverified relationship' : relationshipType(e))} · ${esc(evidenceDate(e))}</span><h2>${esc(e.name || 'Historical relationship')}</h2><p>${esc(nodes.get(e.from_id)?.name)} → ${esc(nodes.get(e.to_id)?.name)}</p><p>${esc(e.narrative || e.description || 'Narrative not recorded.')}</p>${list('Reasons and drivers', [...new Set([...(e.reasons || []), ...(e.causes || [])])])}${list(
        'Milestones',
        e.key_dates?.map((x) => `${x.year ?? '?'} — ${x.label}`),
      )}${people(e.key_figures)}<h3>Evidence</h3>${evidence([...(e.citations || []), ...(e.key_dates || []).flatMap((x) => x.citations || [])])}`;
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
    timelineControl?.reveal?.(id);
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
    n.members.forEach((id) => {
      const b = document.createElement('button');
      b.className = 'relationship';
      b.textContent = nodes.get(id).name;
      b.onclick = () => openNode(id);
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
      timelineControl?.clearSelection?.();
    } else openDetails();
  };
  $('mobile-close-details').onclick = () => detailsDialog.close();
  detailsDialog.addEventListener('close', () => {
    timelineControl?.clearSelection?.(true);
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
  const timeNavigation = $('mobile-pan');
  $('time-earlier').onclick = () => timelineControl?.pan?.(-0.65);
  $('time-later').onclick = () => timelineControl?.pan?.(0.65);
  syncDetailLayout();
  mobile.addEventListener('change', () => {
    syncDetailLayout();
    if (!$('graph').classList.contains('graphiti-host')) render();
    else syncTimelineMode();
  });
  function renderTimeline(graph) {
    if (!renderer) return;
    $('zoom-out').disabled = false;
    $('zoom-in').disabled = false;
    $('period').hidden = false;
    const scoped = scopeNodes();
    const edges = d.edges.filter((e) => e.from_id !== catholicId && e.to_id !== catholicId);
    const years = scoped.map((n) => n.start_year).filter(Number.isFinite);
    if (years.length) {
      $('year-from').value = period?.[0] ?? Math.min(...years) - 10;
      $('year-to').value = period?.[1] ?? Math.max(...years) + 10;
    }
    $('scope-note').textContent =
      layout === 'horizontal'
        ? 'Drag or Shift + wheel moves through time; +/− or Ctrl + wheel zooms. Nearby records form named groups.'
        : 'Wheel zooms; drag pans. Nearby records cluster until you zoom in.';
    const options = {
      container: graph,
      entries: scoped,
      edges,
      period,
      presentation: { isActive },
      onNode: showNode,
      onEdge: showEdge,
      onRange: (domain) => {
        if (!['year-from', 'year-to'].includes(document.activeElement?.id)) {
          $('year-from').value = Math.floor(domain[0]);
          $('year-to').value = Math.ceil(domain[1]);
        }
        $('level').textContent = Math.round(domain[0]) + '–' + Math.round(domain[1]);
        const noun = scoped.length === 1 ? 'church or movement' : 'churches and movements';
        $('count').textContent = `${scoped.length} ${noun} in scope`;
      },
      onCluster: (members, title) => {
        beginDetails();
        $('details').innerHTML =
          '<span class="badge">Nearby records in time</span><h2>' +
          esc(title) +
          '</h2><p>Clustered for display, not a single historical body. Zoom in or select an entry.</p><div id="cluster-members"></div>';
        [...new Map(members.map((n) => [n.id, n])).values()].forEach((n) => {
          const b = document.createElement('button');
          b.className = 'relationship';
          b.textContent = n.name + ' · ' + n.start_year;
          b.onclick = () => {
            showNode(n.id);
            timelineControl?.reveal?.(n.id);
          };
          $('cluster-members').append(b);
        });
      },
    };
    if (graphiti) {
      try {
        const scopedIDs = new Set(scoped.map(({ id }) => id));
        timelineControl = graphiti({
          ...options,
          name: 'Church History timeline',
          orientation: layout === 'horizontal' ? 'horizontal' : 'vertical',
          lanes: window.ChurchTimelineModel.orderTimelineFamilies(families).map((f) => ({ id: f, title: f })),
          laneOf: (n) => n.tradition_family || 'Other',
          placementOf,
          edgePlacementOf: edgeDate,
          isStructural: (edge) => edge.type !== 'influence' && !relationships[edge.id]?.unverified,
          label: timelineLabel,
          groupTitle: (members) => window.churchClusterTitle({ members }),
          edgeLabel: (edge) => edge.name || relationshipType(edge),
          edgeTypeLabel: calendarEdgeType,
          edgeGroupTitle,
          maxPlotHeight: () => Math.max(144, graph.clientHeight - 60),
          presentationData: {
            shortLabel: (node) => (schismMarkers.has(node.id) ? timelineLabel(node) : shortName(node)),
            role: (node) => bodies[node.id]?.role,
            relationshipPhrase,
            curatedGroups: window.CHURCHTREE_GROUPS.map(({ name, members }) => ({ title: name, members })),
            headlineRelationships: edges.flatMap(({ id }) =>
              relationships[id]?.name ? [{ edgeId: id, name: relationships[id].name }] : [],
            ),
            contextPeriods: periods
              .filter(({ sourceNodeId }) => scopedIDs.has(sourceNodeId))
              .map(({ label, start, end, sourceNodeId }) => ({
                label,
                start: renderer.yearDate(start),
                end: renderer.yearDate(end),
                source: sourceNodeId,
              })),
            // Unlinked events appear only in the unfiltered view rather than under an unrelated tradition.
            events: events
              .filter(({ nodeIds }) => (nodeIds.length ? nodeIds.some((id) => scopedIDs.has(id)) : !family && !focus))
              .map(({ id, label, year, source, sources: [primary] }) => ({
                id,
                label,
                placement: renderer.yearPoint(year),
                source,
                sourceLink: { label: primary.title, href: primary.url },
              })),
          },
          lanePickerLabel: 'Traditions',
          initialPresentation: presentation,
          onPresentationChange(next) {
            presentation = next;
            const url = new URL(location.href);
            if (next === 'relationships') url.searchParams.set('presentation', next);
            else url.searchParams.delete('presentation');
            history.replaceState(history.state, '', url);
            syncTimelineMode();
          },
          onSpatialFallback: spatialUnavailable,
        });
        graph.classList.add('graphiti-host');
        timelineStatus.hidden = true;
        timelineControl.setSpatial(mount3D);
      } catch (error) {
        console.error('Graphiti could not draw the timeline', error);
        timelineControl?.destroy();
        graph.classList.remove('graphiti-host');
        graph.replaceChildren();
        timelineControl = null;
        timelineUnavailable('The timeline could not be drawn. Search and details remain available.');
      }
    } else if (window.renderChurchTimeline && window.renderHorizontalTimeline)
      timelineControl = (layout === 'horizontal' ? window.renderHorizontalTimeline : window.renderChurchTimeline)(
        options,
      );
    if (!timelineControl) {
      $('zoom-in').disabled = true;
      $('zoom-out').disabled = true;
      $('period').hidden = true;
      $('level').textContent = 'No dated entries';
      $('count').textContent = scoped.length + ' entries in scope';
    }
    timeNavigation.hidden = !timelineControl;
    if (!graph.classList.contains('graphiti-host') && mobile.matches)
      $('scope-note').textContent =
        layout === 'horizontal' ? 'Drag through time; pinch to zoom.' : 'Drag to pan; pinch or +/− to zoom.';
    syncTimelineMode();
    window.CHURCHTREE_TIMELINE = timelineControl;
  }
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
    graphStage.classList.toggle('lineage-stage', layout === 'lineage');
    $('mobile-range-toggle').hidden = layout === 'lineage';
    timeNavigation.hidden = layout === 'lineage';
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
    timelineControl?.destroy?.();
    graph.classList.remove('graphiti-host');
    graph.replaceChildren();
    timelineControl = null;
    if (layout === 'timeline' || layout === 'horizontal') {
      renderTimeline(graph);
      rememberRenderedSize();
      graph.removeAttribute('aria-busy');
      return;
    }
    syncTimelineMode();
    window.CHURCHTREE_TIMELINE = null;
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
      onLayout: ({ edges: shown }) => {
        if (level === 0) $('count').textContent = `${entries.length} branches · ${shown.length} connections`;
      },
    });
    window.CHURCHTREE_GRAPH = graphControl;
    rememberRenderedSize();
  }
  $('zoom-in').onclick = () => {
    if (timelineControl) {
      timelineControl.step(1.7);
      return;
    }
    if (level < 2) {
      level++;
      render();
    }
  };
  $('zoom-out').onclick = () => {
    if (timelineControl) {
      timelineControl.step(1 / 1.7);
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
    if (timelineControl) {
      if ($('graph').classList.contains('graphiti-host')) period = null;
      if (layout === 'horizontal' || $('graph').classList.contains('graphiti-host')) {
        timelineControl.reset();
        return;
      }
      period = null;
      render();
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
    period = timelineControl?.snapshot().domain || period;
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
      if ($('graph').classList.contains('graphiti-host') && (a < 1 || b > 9998)) {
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
  render();
  new ResizeObserver(() => {
    const size = graphSize();
    if (size === previousSize) return;
    previousSize = size;
    clearTimeout(resizeTimer);
    if (graph.classList.contains('graphiti-host')) {
      timelineControl?.resize();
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
      if (timelineControl && layout !== 'horizontal') period = timelineControl.snapshot().domain;
      render();
      graph.scrollLeft = left;
      graph.scrollTop = top;
      graph.setAttribute('aria-busy', 'false');
    }, 100);
  }).observe(graph);
  renderer = await rendererReady;
  graphiti = renderer.graphiti;
  if (renderer.fallbackFailed)
    timelineUnavailable('The timeline could not be loaded. Search and details remain available.');
  else if (!graphiti && !legacy) timelineUnavailable('Graphiti is unavailable. Showing the standard timeline.');
  if (layout === 'timeline' || layout === 'horizontal') render();
  if (graphiti && initialMode === spatialMode) chooseRenderer(initialMode, false);
  new MutationObserver(() => timelineControl?.refreshTheme?.()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
})();
