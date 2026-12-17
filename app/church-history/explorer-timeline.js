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
    stillGoing: true,
    // No host data yet: no authored story steps, no place itineraries and no network chart.
    stories: false,
    journeys: false,
    networkTime: false,
  });
  window.createChurchTimeline = ({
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
    const initialMode = searchParams.get('timeline');
    const timelineStatus = $('timeline-status');
    const rendererSelect = $('timeline-renderer');
    const rollback2D = $('timeline-rollback-2d');
    const graphTools = document.querySelector('.graph-tools');
    const zoomControls = graphTools.querySelector('.zoom');
    const catholicId = 'catholic-church';
    const schismMarkers = new Set([catholicId, 'eastern-orthodox-tradition']);
    const timelineLabel = (n) => (schismMarkers.has(n.id) ? `${n.name} (${n.start_year} schism)` : n.name);
    const { bodies, relationships, periods, events = [] } = d.presentation;
    const eventSourcePrefix = (id) => `timeline-source-${id}`;
    const eventSources = new Map(
      events.flatMap((event) => event.sources.map((_, i) => [`#${eventSourcePrefix(event.id)}-${i + 1}`, event])),
    );
    const evidenceDialog = $('timeline-evidence');
    graph.addEventListener('click', (click) => {
      const link = click.target.closest('.graphiti-citations a');
      const href = link?.getAttribute('href');
      const event = eventSources.get(href);
      if (!event) return;
      click.preventDefault();
      const { evidence } = window.ChurchDetailsHtml({
        ...event,
        esc: window.HTMLEscape.escNullable,
        sourcePrefix: eventSourcePrefix(event.id),
      });
      $('timeline-evidence-title').textContent = event.label;
      $('timeline-evidence-body').innerHTML = evidence();
      evidenceDialog.showModal();
      $(href.slice(1)).focus();
    });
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
    const timeNavigation = $('mobile-pan');
    $('time-earlier').onclick = () => timelineControl?.pan?.(-0.65);
    $('time-later').onclick = () => timelineControl?.pan?.(0.65);
    function placeCalendarTools() {
      const range = graph.querySelector('.gt-calendar > .gt-range');
      if (!range) return;
      const toolbar = document.createElement('div');
      toolbar.className = 'calendar-toolbar';
      range.before(toolbar);
      toolbar.append(range, graphTools);
      // Playback and the lane picker are secondary to the plot, so they follow it in both visual and
      // focus order, behind the Playback and Key and lists buttons.
      const frame = graph.querySelector('.gt-calendar > .gt-frame');
      const playback = graph.querySelector('.gt-calendar > .gt-playback');
      if (playback) {
        playback.id = 'timeline-playback';
        frame?.after(playback);
      }
      const picker = graph.querySelector('.gt-calendar > .gt-lane-picker');
      if (picker) (playback || frame)?.after(picker);
      // Graphiti moves the key around the plot when it enters or leaves phone overview.
      graph.querySelector('.gt-calendar > .gt-calendar-help').id = 'timeline-key-content';
      syncExtrasToggle();
      syncPlaybackToggle();
    }
    // Playback stays closed until asked for so the plot keeps the graph's height; its caption
    // stays in the accessibility tree for live announcements.
    const playbackToggle = document.createElement('button');
    playbackToggle.type = 'button';
    playbackToggle.id = 'timeline-playback-toggle';
    playbackToggle.className = 'icon-button';
    playbackToggle.setAttribute('aria-label', 'Playback');
    playbackToggle.title = 'Playback';
    playbackToggle.setAttribute('aria-controls', 'timeline-playback');
    playbackToggle.innerHTML =
      '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 3.5v9l7.5-4.5z"/></svg>';
    graphTools.append(playbackToggle);
    playbackToggle.hidden = true;
    graph.classList.add('timeline-playback-collapsed');
    function syncPlaybackToggle() {
      playbackToggle.setAttribute('aria-expanded', String(!graph.classList.contains('timeline-playback-collapsed')));
    }
    playbackToggle.onclick = () => {
      const open = graph.classList.toggle('timeline-playback-collapsed') === false;
      syncPlaybackToggle();
      if (open) graph.querySelector('#timeline-playback')?.scrollIntoView({ block: 'nearest' });
    };
    // The key and entry lists stay in Graphiti's DOM (it focuses and reorders them) but are
    // hidden behind one toolbar button so the plot keeps the vertical space.
    const extrasToggle = document.createElement('button');
    extrasToggle.type = 'button';
    extrasToggle.id = 'timeline-extras-toggle';
    extrasToggle.className = 'icon-button';
    extrasToggle.setAttribute('aria-label', 'Key and lists');
    extrasToggle.title = 'Key and lists';
    extrasToggle.setAttribute('aria-controls', 'timeline-key-content');
    extrasToggle.innerHTML =
      '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 4h8M6 8h8M6 12h8"/><circle cx="2.5" cy="4" r=".6" fill="currentColor"/><circle cx="2.5" cy="8" r=".6" fill="currentColor"/><circle cx="2.5" cy="12" r=".6" fill="currentColor"/></svg>';
    graphTools.append(extrasToggle);
    extrasToggle.hidden = true;
    graph.classList.add('timeline-extras-collapsed');
    const extrasSelector = '.gt-calendar-help, .gt-route-overflow, .gt-dated-relationships, .gt-catalogue';
    function syncExtrasToggle() {
      extrasToggle.setAttribute('aria-expanded', String(!graph.classList.contains('timeline-extras-collapsed')));
    }
    function setExtras(expanded) {
      graph.classList.toggle('timeline-extras-collapsed', !expanded);
      if (!expanded)
        for (const details of graph.querySelectorAll('.graphiti-timeline:not(.gt3d) details[open]'))
          if (details.matches(extrasSelector)) details.open = false;
      syncExtrasToggle();
    }
    extrasToggle.onclick = () => {
      const expand = graph.classList.contains('timeline-extras-collapsed');
      setExtras(expand);
      if (expand) graph.querySelector('#timeline-key-content')?.scrollIntoView({ block: 'nearest' });
    };
    // Graphiti may open a list itself, for example to restore focus to an entry.
    graph.addEventListener(
      'toggle',
      (event) => {
        if (event.target.open && event.target.matches?.(extrasSelector)) setExtras(true);
      },
      true,
    );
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
      timelineStatus.hidden = getView().layout === 'lineage';
      window.showGraphitiError(
        timelineStatus,
        'The timeline could not load. Search and details remain available.',
        error,
      );
    });
    let renderer;
    function rendererURL(mode) {
      const url = new URL(location.href);
      if (mode) url.searchParams.set('timeline', mode);
      else url.searchParams.delete('timeline');
      return url.href;
    }
    function syncTimelineMode() {
      const { layout, scope, compact } = getView();
      const lineage = layout === 'lineage';
      const relationships = !lineage && !mount3D && timelineControl?.presentation?.() === 'relationships';
      const failed = !lineage && Boolean(spatialError);
      const hideZoom = !lineage && (!timelineControl || Boolean(mount3D) || relationships || failed);
      if (hideZoom && zoomControls.contains(document.activeElement)) graph.focus({ preventScroll: true });
      zoomControls.hidden = hideZoom;
      const hideExtras = lineage || hideZoom;
      if (hideExtras && [extrasToggle, playbackToggle].includes(document.activeElement))
        graph.focus({ preventScroll: true });
      extrasToggle.hidden = hideExtras;
      playbackToggle.hidden = hideExtras;
      if (!lineage && !mount3D && !failed) placeCalendarTools();
      const spatialStatus = $('timeline-spatial-status');
      $('timeline-renderers').hidden = lineage;
      graph.hidden = failed;
      $('orientation').hidden = lineage || Boolean(mount3D) || relationships || failed;
      rendererSelect.disabled = !renderer;
      rendererSelect.value = loading3D || mount3D || spatialError ? spatialMode : '';
      spatialStatus.hidden = lineage || !spatialNote;
      const note = $('timeline-spatial-note');
      if (note.textContent !== (spatialNote || '')) note.textContent = spatialNote || '';
      rollback2D.href = rendererURL('');
      if (lineage) return;
      timeNavigation.hidden = !timelineControl || relationships || failed;
      $('period').hidden = !timelineControl || relationships || failed;
      $('mobile-range-toggle').hidden = !timelineControl || relationships || failed;
      $('reset').hidden = relationships;
      $('level').hidden = relationships;
      const title =
        scope +
        (mount3D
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
        $('scope-note').textContent = mount3D
          ? 'Drag to orbit. Pinch or scroll to zoom.'
          : relationships
            ? 'Choose a church or movement to see its recorded relationships.'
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
        mount3D = spatialNote = null;
        loading3D = false;
        graph.hidden = false;
        timelineControl?.setSpatial?.(null);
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
        timelineControl?.setSpatial?.(mount);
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
      chooseRenderer('');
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
      const { layout, period, unfiltered } = getView();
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
        timelineControl = renderer.renderGraphiti({
          ...options,
          name: 'Church History timeline',
          inspector: false,
          orientation: layout === 'horizontal' ? 'horizontal' : 'vertical',
          lanes: window.ChurchTimelineModel.orderTimelineFamilies(families).map((f) => ({ id: f, title: f })),
          laneOf: (n) => n.tradition_family || 'Other',
          placementOf: nodePlacement,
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
              .filter(({ nodeIds }) => (nodeIds.length ? nodeIds.some((id) => scopedIDs.has(id)) : unfiltered))
              .map(({ id, label, year, sources }) => ({
                id,
                label,
                placement: renderer.placementOf({ start: year }),
                citations: sources.map(({ publisher, title }, i) => ({
                  name: publisher || title,
                  marker: i + 1,
                  href: `#${eventSourcePrefix(id)}-${i + 1}`,
                })),
              })),
          },
          lanePickerLabel: 'Traditions',
          motion: timelineMotion,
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
        timelineStatus.hidden = true;
        timelineControl.setSpatial(mount3D);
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
      timelineStatus.hidden = getView().layout === 'lineage' || !timelineStatus.hasChildNodes();
      window.CHURCHTREE_TIMELINE = null;
    }
    async function initialize() {
      renderer = await rendererReady;
      if (getView().layout !== 'lineage') onReady();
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
      reset,
      render: renderTimeline,
      sync: syncTimelineMode,
      initialize,
    };
  };
})();
