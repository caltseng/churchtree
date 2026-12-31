(() => {
  'use strict';
  // Every Graphiti motion capability is set explicitly; see docs/architecture/README.md#graphiti-motion.
  const timelineMotion = Object.freeze({
    level: 'full',
    entrance: true,
    feedback: true,
    dataChanges: true,
    trace: true,
    glide: true,
    transitions: true,
    playback: true,
    compactPlayback: true,
    stillGoing: true,
    // No host data yet: no authored story steps, no place itineraries and no network chart.
    stories: false,
    journeys: false,
    networkTime: false,
  });
  const namedLineage = Object.freeze({
    defaultOrientation: 'vertical',
    reveal: 'eras-first',
    minRowHeight: 62,
    minColumnWidth: 148,
    rowHeaderWidth: 260,
    columnHeaderWidth: 156,
    showLineageNote: false,
    landmarks: true,
    eraNames: 'full',
  });
  // Graphiti annotation lane matching no tradition lane: shown unfocused, hidden under any lane focus.
  const CROSS_TRADITION_LANE = 'church-history:cross-tradition';
  window.createChurchTimeline = ({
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
    showGroup,
    getView,
    onReady,
  }) => {
    const $ = (id) => document.getElementById(id);
    let timelineControl = null;
    graph.addEventListener('click', (event) => {
      const group = event.target.closest('button[data-gt-action^=\'["group",\'][aria-pressed="true"]');
      if (!group) return;
      // Graphiti groups are transient aggregates, not nodes in onViewChange.
      const preview = graph.querySelector('.gt-preview.gt-selection-card:not([hidden])');
      const members = Array.from(
        preview?.querySelectorAll('li button[data-gt-action^=\'["node",\']') || [],
        (button) => JSON.parse(button.dataset.gtAction)[1],
      );
      if (members.length) showGroup(preview.querySelector('header strong').textContent, members);
    });
    const { searchParams } = new URL(location.href);
    let presentation = searchParams.get('presentation') === 'relationships' ? 'relationships' : 'calendar';
    const spatialMode = 'graphiti-3d';
    const classicMode = 'graphiti-classic';
    const initialMode = searchParams.get('timeline');
    let flatMode = searchParams.get('calendar') === 'classic' ? classicMode : '';
    const calendarOptions = () => (flatMode === classicMode ? null : namedLineage);
    const timelineStatus = $('timeline-status');
    const rendererSelect = $('timeline-renderer');
    const rollback2D = $('timeline-rollback-2d');
    const graphTools = document.querySelector('.graph-tools');
    const zoomControls = graphTools.querySelector('.zoom');
    const share = $('timeline-share');
    const shareDialog = $('timeline-share-dialog');
    const shareURL = $('timeline-share-url');
    const focusedLane = () => (getView().tracing ? null : new URL(location.href).searchParams.get('lane'));
    function syncLaneURL(lane) {
      if (getView().tracing) return;
      const url = new URL(location.href);
      if (url.searchParams.get('lane') === (lane ?? null)) return;
      if (lane === undefined) url.searchParams.delete('lane');
      else url.searchParams.set('lane', lane);
      history.replaceState(history.state, '', url);
    }
    share.onclick = () => {
      shareURL.value = location.href;
      shareDialog.showModal();
      shareURL.select();
    };
    const catholicId = 'catholic-church';
    const schismMarkers = new Set([catholicId, 'eastern-orthodox-tradition']);
    const timelineLabel = (n) => (schismMarkers.has(n.id) ? `${n.name} (${n.start_year} schism)` : n.name);
    const { bodies, relationships, periods, events = [], eras } = d.presentation;
    let plottedEras = [];
    const titleForMembers = (ids) => window.churchClusterEra(eras, ids)?.title;
    const eventSourcePrefix = (id) => `timeline-source-${id}`;
    const eventSources = new Map(
      events.flatMap((event) => event.sources.map((_, i) => [`#${eventSourcePrefix(event.id)}-${i + 1}`, event])),
    );
    const evidenceDialog = $('timeline-evidence');
    const esc = window.HTMLEscape.escNullable;
    function showTimelineEvidence(title, html, source) {
      $('timeline-evidence-title').textContent = title;
      $('timeline-evidence-body').innerHTML = html;
      evidenceDialog.showModal();
      if (source) $(source).focus();
    }
    evidenceDialog.addEventListener('click', (event) => {
      const marker = event.target.closest('a.citation-marker');
      if (!marker) return;
      const source = $(marker.hash.slice(1));
      const evidence = source?.closest('details');
      if (!evidence) return;
      event.preventDefault();
      evidence.open = true;
      source.focus();
    });
    const eraSources = document.createElement('button');
    eraSources.type = 'button';
    eraSources.textContent = 'Era sources';
    eraSources.setAttribute('aria-haspopup', 'dialog');
    eraSources.setAttribute('aria-controls', evidenceDialog.id);
    eraSources.onclick = () => {
      const lane = focusedLane();
      const visibleEras = plottedEras.filter((era) => !lane || era.lane === lane);
      const html = visibleEras
        .map((era, index) => {
          const { markers, evidence } = window.ChurchDetailsHtml({
            ...era,
            esc,
            sourcePrefix: `timeline-era-source-${index}`,
          });
          const dates = era.start === era.end ? era.start : `${era.start}–${era.end}`;
          const label = lane ? era.title : `${era.lane}: ${era.title}`;
          return `<p>${esc(label)} · ${dates}${markers(era.citations.map(({ id }) => id))}</p>
            <details><summary>Evidence for ${esc(era.title)}</summary>${evidence()}</details>`;
        })
        .join('');
      graph.querySelector('.gt-lists-close').click();
      showTimelineEvidence(lane ? `${lane} era sources` : 'Era sources', html);
    };
    let eraReveal = 0;
    graph.addEventListener(
      'click',
      (click) => {
        const eraTrack = click.target.closest('.gt-named-header[data-gt-track^="era:"]');
        if (!eraTrack) return;
        const era = plottedEras[Number(eraTrack.dataset.gtTrack.slice(4))];
        if (era) revealEraMembers(eraTrack.closest('.gt-viewport'), era.members, click.detail === 0);
      },
      { capture: true },
    );
    graph.addEventListener('click', (click) => {
      if (click.detail === 0 && click.target.closest('.gt-playback-toggle[aria-pressed="true"]')) {
        const pause = graph.querySelector('.gt-playback:not([hidden]) .gt-playback-pause');
        pause?.focus({ preventScroll: true });
        pause?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
      const link = click.target.closest('.graphiti-citations a');
      const href = link?.getAttribute('href');
      const event = eventSources.get(href);
      if (!event) return;
      click.preventDefault();
      const { evidence } = window.ChurchDetailsHtml({
        ...event,
        esc,
        sourcePrefix: eventSourcePrefix(event.id),
      });
      showTimelineEvidence(event.label, evidence(), href.slice(1));
    });
    function revealEraMembers(plot, members, focus) {
      const request = ++eraReveal;
      const inScope = new Set(scopeNodes().map(({ id }) => id));
      const target = members.find((id) => inScope.has(id));
      if (!target) return;
      const vertical = plot.dataset.orientation === 'vertical';
      const axis = vertical ? 'scrollLeft' : 'scrollTop';
      const size = vertical ? 'clientWidth' : 'clientHeight';
      const far = vertical ? 'scrollWidth' : 'scrollHeight';
      const gutter = parseFloat(getComputedStyle(plot)[vertical ? 'scrollPaddingLeft' : 'scrollPaddingTop']);
      const schedule = () => requestAnimationFrame(() => requestAnimationFrame(reveal));
      let reset = false;
      function reveal() {
        if (request !== eraReveal || !plot.isConnected || plot.dataset.gtReveal !== 'churches') return;
        const control = plot.querySelector(`[data-gt-lineage-node="${CSS.escape(target)}"]`);
        if (control) {
          const position = vertical ? control.offsetLeft : control.offsetTop;
          plot[axis] = position - (gutter || 0);
          if (focus && document.activeElement === plot) control.focus({ preventScroll: true });
        } else if (plot[axis] < plot[far] - plot[size] - 1) {
          // Graphiti mounts names near the viewport, so advance across the virtualized tracks.
          plot[axis] += plot[size] * 0.75;
          schedule();
        } else if (!reset && plot[axis]) {
          reset = true;
          plot[axis] = 0;
          schedule();
        }
      }
      schedule();
    }
    const relationshipPhrase = (edge) => relationships[edge.id]?.phrase?.trim();
    const shortName = (node) => bodies[node.id]?.shortLabel || label(node);
    const nameOf = (id) => shortName(nodes.get(id));
    const namesOf = (ids) => new Intl.ListFormat('en').format([...new Set(ids)].map(nameOf));
    const edgeDescription = (edge) => {
      const phrase = relationshipPhrase(edge);
      const relation = phrase || edge.name || relationshipType(edge);
      return phrase
        ? `${nameOf(edge.from_id)} ${phrase} ${nameOf(edge.to_id)}`
        : `${nameOf(edge.from_id)} — ${relation} — ${nameOf(edge.to_id)}`;
    };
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
      return renderer.placementOf({
        start: info?.dateBasis === 'target-start' ? null : edge.year,
        kind: !info?.approximate && info?.endYear ? 'interval' : 'point',
        end: info?.endYear,
        approximate: info?.approximate,
      });
    }
    const calendarEdgeType = (edge) => {
      if (relationships[edge.id]?.unverified) return 'Unverified relationship';
      if (edge.type === 'continuation') return 'Continuation';
      if (edge.type === 'influence') return 'Influence';
      return relationshipType(edge);
    };
    const edgeCardLabel = (edge) => {
      const phrase = relationshipPhrase(edge);
      if (!phrase) return calendarEdgeType(edge);
      const cardPhrase = phrase.replace(/,\s*leading to$/i, '');
      const label = `${cardPhrase.charAt(0).toUpperCase()}${cardPhrase.slice(1)}`;
      return relationships[edge.id]?.unverified ? `Unverified: ${label}` : label;
    };
    const timeNavigation = $('mobile-pan');
    const narrowPhone = matchMedia('(max-width: 359px)');
    function placeTimeNavigation() {
      const host = narrowPhone.matches && !share.hidden ? $('view-settings') : graphTools;
      if (timeNavigation.parentElement !== host) host.append(timeNavigation);
    }
    narrowPhone.addEventListener('change', placeTimeNavigation);
    $('time-earlier').onclick = () => timelineControl?.pan?.(-0.65);
    $('time-later').onclick = () => timelineControl?.pan?.(0.65);
    function placeCalendarTools() {
      const header = graph.querySelector('.gt-calendar > .gt-header');
      if (!header || header.contains(graphTools)) return;
      header.classList.add('calendar-toolbar');
      header.prepend(header.querySelector('.gt-range'));
      header.append(graphTools);
    }
    function restoreGraphTools() {
      if (!graph.contains(graphTools)) return;
      // Keep the host controls when Graphiti replaces its renderer.
      if (graphTools.contains(document.activeElement)) graph.focus({ preventScroll: true });
      graph.after(graphTools);
    }
    let mount3D, spatialNote, spatialError;
    let loading3D = false;
    let rendererRequest = 0;
    // Load the timeline renderer alongside setup so search, details and filters respond immediately.
    const rendererReady = window.loadTimelineRenderer().catch((error) => {
      timelineStatus.hidden = false;
      window.showGraphitiError(
        timelineStatus,
        'The timeline could not load. Search and details remain available.',
        error,
      );
    });
    let renderer;
    function rendererURL(mode) {
      const url = new URL(location.href);
      if (mode === spatialMode) url.searchParams.set('timeline', spatialMode);
      else {
        url.searchParams.delete('timeline');
        if (mode === classicMode) url.searchParams.set('calendar', 'classic');
        else url.searchParams.delete('calendar');
      }
      return url.href;
    }
    function syncTimelineMode() {
      const { layout, scope, compact, tracing } = getView();
      const spatial = !tracing && Boolean(mount3D);
      const relationships = !spatial && timelineControl?.presentation?.() === 'relationships';
      const failed = !tracing && Boolean(spatialError);
      const hideZoom = !timelineControl || spatial || relationships || failed;
      if (hideZoom && graphTools.contains(document.activeElement)) graph.focus({ preventScroll: true });
      share.hidden = hideZoom;
      placeTimeNavigation();
      zoomControls.hidden = hideZoom;
      if (!spatial && !failed) placeCalendarTools();
      const key = graph.querySelector('.gt-lists-key');
      if (key && !hideZoom && calendarOptions() && plottedEras.length) {
        if (!key.contains(eraSources)) key.append(eraSources);
      } else eraSources.remove();
      const spatialStatus = $('timeline-spatial-status');
      graph.hidden = failed;
      $('orientation').hidden = spatial || relationships || failed;
      rendererSelect.disabled = !renderer || tracing;
      rendererSelect.value = !tracing && (loading3D || mount3D || spatialError) ? spatialMode : flatMode;
      spatialStatus.hidden = tracing || !spatialNote;
      const note = $('timeline-spatial-note');
      if (note.textContent !== (spatialNote || '')) note.textContent = spatialNote || '';
      rollback2D.href = rendererURL(flatMode);
      timeNavigation.hidden = !timelineControl || relationships || failed;
      $('period').hidden = !timelineControl || relationships || failed;
      $('mobile-range-toggle').hidden = !timelineControl || relationships || failed;
      $('reset').hidden = relationships;
      $('level').hidden = relationships;
      const title =
        scope +
        (spatial
          ? ' · 3D timeline'
          : relationships
            ? ' · relationships'
            : layout === 'horizontal'
              ? ' · horizontal timeline'
              : ' · proportional timeline');
      $('scope-title').textContent = compact ? scope : title;
      $('scope-title').setAttribute('aria-label', title);
      $('scope-title').title = title;
      if ($('graph').classList.contains('graphiti-host'))
        $('scope-note').textContent = spatial
          ? 'Drag to orbit. Pinch or scroll to zoom.'
          : relationships
            ? 'Choose a church or movement to see its recorded relationships.'
            : calendarOptions()
              ? 'Choose a tradition, then an era. For cited events and playback, choose Classic calendar in Filters.'
              : 'Drag to pan. Pinch or use +/− to zoom.';
    }
    function spatialUnavailable(error) {
      const hadFocus = graph.contains(document.activeElement);
      mount3D = null;
      loading3D = false;
      spatialError = error;
      spatialNote = 'Graphiti 3D is unavailable.';
      window.showGraphitiError($('timeline-spatial-error'), 'Graphiti 3D could not load or render.', error);
      syncTimelineMode();
      if (hadFocus) $('timeline-spatial-error').querySelector('button').focus();
    }
    async function chooseRenderer(mode, updateURL = true) {
      const request = ++rendererRequest;
      spatialError = null;
      $('timeline-spatial-error').replaceChildren();
      if (updateURL) history.replaceState(history.state, '', rendererURL(mode));
      if (mode !== spatialMode) {
        if (mode !== flatMode) restoreGraphTools();
        flatMode = mode;
        mount3D = spatialNote = null;
        loading3D = false;
        graph.hidden = false;
        timelineControl?.setSpatial?.(null, calendarOptions());
        syncTimelineMode();
        return;
      }
      loading3D = true;
      spatialNote = 'Loading Graphiti 3D…';
      syncTimelineMode();
      try {
        const mount = await window.loadSpatialTimeline();
        if (request !== rendererRequest) return;
        mount3D = mount;
        loading3D = false;
        spatialNote = 'Graphiti 3D.';
        restoreGraphTools();
        if (!getView().tracing) timelineControl?.setSpatial?.(mount);
        syncTimelineMode();
      } catch (error) {
        if (request === rendererRequest) spatialUnavailable(error);
      }
    }
    rendererSelect.onchange = () => chooseRenderer(rendererSelect.value);
    rollback2D.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !renderer) return;
      event.preventDefault();
      const hadFocus = rollback2D === document.activeElement;
      chooseRenderer(flatMode);
      if (hadFocus) $('mobile-settings-toggle').focus({ preventScroll: true });
    };
    const nodePlacement = (record) => {
      const start = Number.isInteger(record.start_year) ? record.start_year : null;
      if (schismMarkers.has(record.id) || start === null) return renderer.placementOf({ start });
      return renderer.placementOf({
        kind: 'interval',
        start,
        end: Number.isInteger(record.end_year) ? record.end_year : null,
        ongoing: isActive(record),
      });
    };
    function renderTimeline() {
      const { layout, period, unfiltered, tracing } = getView();
      if (!renderer) {
        syncTimelineMode();
        return;
      }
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
      };
      try {
        // Graphiti measures synchronously on mount; size the host before that first paint.
        graph.classList.add('graphiti-host');
        const scopedIDs = new Set(scoped.map(({ id }) => id));
        plottedEras = eras.filter(({ members }) => members.some((id) => scopedIDs.has(id)));
        const laneOfId = (id) => nodes.get(id)?.tradition_family || 'Other';
        // Cross-tradition and unlinked events belong to no single lane, so any lane focus hides them.
        const eventLane = (nodeIds) => {
          const lanes = new Set(nodeIds.map(laneOfId));
          return lanes.size === 1 ? [...lanes][0] : CROSS_TRADITION_LANE;
        };
        timelineControl = renderer.renderGraphiti({
          ...options,
          name: 'Church History timeline',
          inspector: false,
          orientation: layout === 'horizontal' ? 'horizontal' : namedLineage.defaultOrientation,
          namedLineage: calendarOptions(),
          lanes: window.ChurchTimelineModel.orderTimelineFamilies(families).map((f) => ({ id: f, title: f })),
          laneOf: (n) => n.tradition_family || 'Other',
          placementOf: nodePlacement,
          edgePlacementOf: edgeDate,
          isStructural,
          label: timelineLabel,
          groupTitle: (members) => titleForMembers(members.map(({ id }) => id)),
          edgeLabel: edgeDescription,
          edgeTypeLabel: edgeCardLabel,
          edgeGroupTitle,
          maxPlotHeight: () => Math.max(144, graph.clientHeight - 60),
          presentationData: {
            shortLabel: (node) => (schismMarkers.has(node.id) ? timelineLabel(node) : shortName(node)),
            role: (node) => bodies[node.id]?.role,
            relationshipPhrase,
            eras: plottedEras.map(({ lane, title, start, end }) => ({
              lane,
              title,
              start: renderer.yearDate(start),
              end: renderer.yearDate(end),
            })),
            milestones: Object.keys(bodies).filter((id) => bodies[id].milestone && scopedIDs.has(id)),
            // Preserve the pinned renderer's editorial stacks without overriding cross-era names.
            curatedGroups: window.CHURCHTREE_GROUPS.map(({ members }) => ({
              title: titleForMembers(members) ?? '',
              members,
            })),
            headlineRelationships: edges.flatMap((edge) =>
              relationships[edge.id]?.name ? [{ edgeId: edge.id, name: edgeDescription(edge) }] : [],
            ),
            contextPeriods: periods
              .filter(({ sourceNodeId }) => scopedIDs.has(sourceNodeId))
              .map(({ label, start, end, sourceNodeId }) => ({
                label,
                start: renderer.yearDate(start),
                end: renderer.yearDate(end),
                source: sourceNodeId,
                lane: laneOfId(sourceNodeId),
              })),
            // Unlinked events appear only in the unfiltered view rather than under an unrelated tradition.
            events: events
              .filter(({ nodeIds }) => (nodeIds.length ? nodeIds.some((id) => scopedIDs.has(id)) : unfiltered))
              .map(({ id, label, year, sources, nodeIds }) => ({
                id,
                label,
                placement: renderer.placementOf({ start: year }),
                lane: eventLane(nodeIds),
                citations: sources.map(({ publisher, title }, i) => ({
                  name: publisher || title,
                  marker: i + 1,
                  href: `#${eventSourcePrefix(id)}-${i + 1}`,
                })),
              })),
          },
          motion: timelineMotion,
          initialPresentation: tracing ? undefined : presentation,
          initialFocusedLane: focusedLane(),
          onLaneFocusChange: syncLaneURL,
          onPresentationChange(next) {
            if (tracing) return;
            presentation = next;
            const url = new URL(location.href);
            if (next === 'relationships') url.searchParams.set('presentation', next);
            else url.searchParams.delete('presentation');
            history.replaceState(history.state, '', url);
            syncTimelineMode();
          },
          onSpatialFallback: spatialUnavailable,
        });
        timelineStatus.hidden = true;
        if (!tracing) timelineControl.setSpatial(mount3D);
      } catch (error) {
        timelineControl?.destroy();
        graph.classList.remove('graphiti-host');
        graph.replaceChildren();
        timelineControl = null;
        timelineStatus.hidden = false;
        window.showGraphitiError(
          timelineStatus,
          'The timeline could not be drawn. Search and details remain available.',
          error,
        );
      }
      if (!timelineControl) {
        $('zoom-in').disabled = true;
        $('zoom-out').disabled = true;
        $('period').hidden = true;
        $('level').textContent = 'No dated entries';
        $('count').textContent = scoped.length + ' entries in scope';
      }
      syncTimelineMode();
      window.CHURCHTREE_TIMELINE = timelineControl;
    }
    function reset() {
      restoreGraphTools();
      timelineControl?.destroy?.();
      graph.classList.remove('graphiti-host');
      graph.replaceChildren();
      timelineControl = null;
      timeNavigation.hidden = true;
      timelineStatus.hidden = !timelineStatus.hasChildNodes();
      window.CHURCHTREE_TIMELINE = null;
    }
    async function initialize() {
      renderer = await rendererReady;
      onReady();
      if (renderer && initialMode === spatialMode) chooseRenderer(initialMode, false);
      new MutationObserver(() => timelineControl?.refreshTheme?.()).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    }
    return {
      get control() {
        return timelineControl;
      },
      closeLists() {
        graph.querySelector('.gt-lists-toggle[aria-expanded="true"]')?.click();
      },
      reset,
      render: renderTimeline,
      sync: syncTimelineMode,
      initialize,
    };
  };
})();
