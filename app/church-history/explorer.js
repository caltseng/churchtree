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
  // `ancestry` drills the shared Graphiti timeline down to one body and its recorded ancestors.
  let family = '',
    selected = null,
    ancestry = null,
    focus = null,
    layout = 'timeline',
    period = null;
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
  const isStructural = (edge) => edge.type !== 'influence' && !relationships[edge.id]?.unverified;
  function evidenceDate(edge) {
    const info = relationships[edge.id];
    if (info?.dateBasis === 'target-start') return `Claim undated; ${edge.year} dates the target’s beginning`;
    if (info?.approximate) return `About ${edge.year}`;
    if (info?.endYear) return `${edge.year}–${info.endYear}`;
    return edge.year ?? 'Date unknown';
  }
  function relationshipEvidence(edge) {
    const qualifier = relationships[edge.id]?.unverified ? 'Unverified relationship' : relationshipType(edge);
    return `${qualifier} · ${evidenceDate(edge)}`;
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
    isStructural,
    scopeNodes,
    showNode,
    showEdge,
    showGroup: showTimelineGroup,
    getView: () => ({
      layout,
      period,
      tracing: Boolean(ancestry),
      scope: ancestry ? fullName(nodes.get(ancestry)) + ' · ancestry' : family || 'All branches',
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
        .filter((e) => e.to_id === next && isStructural(e))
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
          ? d.edges
              .filter((e) => e.from_id === n.id && isStructural(e) && ['merge', 'continuation'].includes(e.type))
              .map((e) => e.to_id)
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
    addDetailsClose();
  }
  async function showNode(id) {
    const request = beginDetails();
    const initial = nodes.get(id);
    selected = id;
    $('details').innerHTML =
      `<span class="badge">Historical body</span><h2>${esc(initial.name)}</h2><p role="status">Loading details…</p>`;
    addDetailsClose();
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
    addDetailsClose();
    $('details')
      .querySelectorAll('[data-successor]')
      .forEach((b) => (b.onclick = () => openNode(b.dataset.successor)));
    $('ancestry').onclick = () => {
      traceAncestry(id);
      if (detailsDialog.open) detailsDialog.close();
    };
    relationships.forEach((e) => {
      const b = document.createElement('button');
      b.className = 'relationship';
      b.textContent = `${fullName(nodes.get(e.from_id))} → ${fullName(nodes.get(e.to_id))} · ${relationshipEvidence(e)}`;
      b.onclick = () => showEdge(e);
      $('relationships').append(b);
    });
    $('details').scrollTop = 0;
  }
  async function showEdge(entry) {
    const request = beginDetails();
    $('details').innerHTML =
      `<span class="badge">Historical relationship</span><h2>${esc(entry.name || 'Historical relationship')}</h2><p role="status">Loading details…</p>`;
    addDetailsClose();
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
      `<span class="badge">${esc(relationshipEvidence(e))}</span><h2>${esc(e.name || 'Historical relationship')}</h2><p>${esc(nodes.get(e.from_id)?.name)} → ${esc(nodes.get(e.to_id)?.name)}</p><p>${esc(e.narrative || e.description || 'Narrative not recorded.')}${markers(e.citations)}</p>${list('Reasons and drivers', [...new Set([...(e.reasons || []), ...(e.causes || [])])])}${milestones(e.key_dates)}${people(e.key_figures)}<h3>Evidence</h3>${evidence()}`;
    addDetailsClose();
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
    const era = window.churchClusterEra(d.presentation.eras, members);
    let framing = '';
    if (era?.title === title) {
      const { markers, evidence } = window.ChurchDetailsHtml({ ...era, esc });
      framing = `<p>Editorial era: ${esc(era.title)}${markers(era.citations.map(({ id }) => id))}</p><details><summary>Era evidence</summary>${evidence()}</details>`;
    }
    $('details').innerHTML =
      `<span class="badge">Historical group</span><h2>${esc(title)}</h2>${framing}<p>A display group of ${members.length} recorded entries, not a separate denomination.</p><h3>Included entries</h3><div id="group-members"></div>`;
    addDetailsClose();
    if (framing) {
      const evidence = $('details').querySelector('details');
      $('details')
        .querySelectorAll('p a.citation-marker')
        .forEach((link) => {
          link.addEventListener('click', (event) => {
            event.preventDefault();
            evidence.open = true;
            evidence.querySelector(link.getAttribute('href')).focus();
          });
        });
    }
    groupMemberButtons(members, showNode);
    $('details').scrollTop = 0;
  }
  function openNode(id) {
    selected = id;
    period = null;
    family = nodes.get(id).tradition_family || 'Other';
    setAncestry(null);
    render();
    showNode(id);
    timeline.control?.reveal?.(id);
  }
  function setAncestry(id) {
    const url = new URL(location.href);
    if (!ancestry && id && !url.searchParams.has('ancestry')) {
      // Preserve the return range in a shared link, not the range explored during the trace.
      const domain = timeline.control?.snapshot().domain || period;
      if (domain) url.searchParams.set('ancestry-return-range', domain.join(','));
      if (family) url.searchParams.set('ancestry-return-branch', family);
    }
    ancestry = id && nodes.has(id) ? id : null;
    focus = ancestry ? ancestors(ancestry) : null;
    if (ancestry) url.searchParams.set('ancestry', ancestry);
    else {
      url.searchParams.delete('ancestry');
      url.searchParams.delete('ancestry-return-range');
      url.searchParams.delete('ancestry-return-branch');
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  function traceAncestry(id) {
    selected = id;
    setAncestry(id);
    period = null;
    render();
    timeline.control?.reveal?.(id);
  }
  function clearAncestry() {
    const range = new URL(location.href).searchParams.get('ancestry-return-range')?.split(',');
    const [start, end] = range?.map(Number) || [];
    period =
      range?.length === 2 && range.every((value) => value.trim()) && start > -10000 && end < 10000 && start < end
        ? [start, end]
        : null;
    setAncestry(null);
    render();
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
  function addDetailsClose() {
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'icon-button details-close';
    close.setAttribute('aria-label', 'Close details');
    close.title = 'Close details (Esc)';
    close.innerHTML =
      '<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    close.onclick = () => dismissFocus(true);
    detailsPanel.prepend(close);
  }
  // Phones read details in a modal sheet whose own "Back to graph" closes it and clears selection.
  function dismissFocus(restoreFocus = false) {
    const recordShown = !mobile.matches && detailsPanel.querySelector('.details-close');
    if (!timeline.control?.selection?.() && !recordShown) return false;
    const hadFocus = detailsPanel.contains(document.activeElement);
    const focusedAction = graph.contains(document.activeElement) && document.activeElement.dataset?.gtAction;
    selected = null;
    timeline.control?.clearSelection?.();
    if (mobile.matches) {
      if (detailsDialog.open) detailsDialog.close();
    } else scopeIntroduction();
    if (!restoreFocus && !hadFocus) return true;
    if (!graph.contains(document.activeElement)) graph.focus({ preventScroll: true });
    // A redraw can replace the focused plot control; return focus to its replacement.
    else if (focusedAction)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (graph.contains(document.activeElement)) return;
          const control = [...graph.querySelectorAll('button[data-gt-action]')].find(
            (button) => button.dataset.gtAction === focusedAction,
          );
          (control || graph).focus({ preventScroll: true });
        }),
      );
    return true;
  }
  let press = null;
  document.addEventListener(
    'pointerdown',
    (event) => (press = event.isPrimary ? { x: event.clientX, y: event.clientY } : null),
    true,
  );
  // A click or tap on empty plot space dismisses the focused record; drags that pan do not.
  graph.addEventListener('click', (event) => {
    if (event.defaultPrevented || !press || !(event.target instanceof Element)) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) return;
    if (!event.target.closest('.gt-viewport')) return;
    if (
      event.target.closest(
        'button, a, input, select, textarea, summary, label, [data-gt-action], [data-gt-mark], .gt-preview, .gt-named-track',
      )
    )
      return;
    dismissFocus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
    if (document.querySelector('dialog[open]')) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea, .explorer-header')) return;
    if (dismissFocus(true)) event.preventDefault();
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
    lifespan,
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
  function render() {
    document.body.classList.add('timeline-layout');
    $('branch').value = ancestry ? '' : family;
    $('orientation-vertical').setAttribute('aria-pressed', String(layout === 'timeline'));
    $('orientation-horizontal').setAttribute('aria-pressed', String(layout === 'horizontal'));
    const clear = $('clear-focus');
    clear.hidden = !ancestry;
    if (ancestry) {
      const body = nodes.get(ancestry);
      clear.querySelector('span').textContent = `${label(body)} ancestry`;
      clear.setAttribute('aria-label', `Clear ${label(body)} ancestry`);
      clear.title = `Clear ${fullName(body)} ancestry and return to the previous view`;
    }
    timeline.reset();
    timeline.render();
    rememberRenderedSize();
    graph.removeAttribute('aria-busy');
  }
  $('zoom-in').onclick = () => timeline.control?.step(1.7);
  $('zoom-out').onclick = () => timeline.control?.step(1 / 1.7);
  $('branch').onchange = () => {
    period = null;
    family = $('branch').value;
    selected = null;
    setAncestry(null);
    scopeIntroduction();
    render();
  };
  $('reset').onclick = () => {
    period = null;
    if (timeline.control) {
      timeline.control.reset();
      return;
    }
    render();
  };
  function changeOrientation(next) {
    if (layout === next) return;
    period = timeline.control?.snapshot().domain || period;
    layout = next;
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
    const hadFocus = $('clear-focus') === document.activeElement;
    clearAncestry();
    if (hadFocus) graph.focus({ preventScroll: true });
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
  const sharedAncestry = new URL(location.href).searchParams.get('ancestry');
  if (sharedAncestry && nodes.has(sharedAncestry)) {
    const returnBranch = new URL(location.href).searchParams.get('ancestry-return-branch');
    if (families.includes(returnBranch)) family = returnBranch;
    selected = sharedAncestry;
    setAncestry(sharedAncestry);
  } else if (sharedAncestry) setAncestry(null);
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
  if (ancestry) timeline.control?.reveal?.(ancestry);
})();
