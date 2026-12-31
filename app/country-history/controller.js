(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    data = window.COUNTRY_HISTORY_DATA,
    dates = window.HistoricalDates,
    normalize = window.normalizeChurchSearch;
  if (!data || !dates || !normalize) {
    $('load-status').textContent =
      'Interactive data could not load. The complete sourced text remains available below.';
    return;
  }
  const graphitiLoader = document.currentScript.dataset.src;
  let renderer, rendererLoad;
  const nodes = data.events.map((e) => {
    const bounds = dates.bounds(e.date);
    return {
      ...e,
      name: e.title,
      start_year: bounds?.start,
      interval_end: bounds?.end,
      tradition_family: data.lanes.find((l) => l.id === e.lane_id).label,
    };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const originals = new Map([...$('record-list').children].map((el) => [el.id, el]));
  const { chapters } = data.reading;
  const chapterFor = (id) => chapters.find((c) => c.events.includes(id));
  let chapter = chapters[0];
  const views = [...$('history-views').querySelectorAll('[data-history-view]')];
  const dialog = $('record-dialog'),
    graph = $('graph'),
    sidebar = $('selection'),
    textSelection = $('text-selection'),
    detailHosts = [$('reading-selection'), $('dialog-content'), sidebar, textSelection];
  let filters;
  let control = null,
    orientation = 'vertical',
    mode = 'timeline',
    selected = null,
    range = null,
    trigger = null;
  let renderedQuery = '';
  let mountedTimelineIds = new Set();
  function readQuery() {
    const query = new URLSearchParams(location.search);
    const lane = query.get('lane');
    filters = {
      q: query.get('q') || '',
      lane: data.lanes.some((l) => l.id === lane) ? lane : '',
      from: query.get('from') || '',
      to: query.get('to') || '',
    };
    $('search').value = filters.q;
    $('lane').value = filters.lane;
    $('year-from').value = filters.from;
    $('year-to').value = filters.to;
    orientation = query.get('orientation') === 'horizontal' ? 'horizontal' : 'vertical';
    const view = query.get('view');
    mode =
      view === 'text' || (!view && location.hash === '#record-list') ? 'text' : view === 'era' ? 'era' : 'timeline';
    chapter = chapters.find((c) => c.id === query.get('era')) || chapters[0];
  }
  function updateQuery() {
    const url = new URL(location.href);
    if (mode !== 'text' && url.hash === '#record-list') url.hash = '';
    for (const [key, value] of Object.entries({
      ...filters,
      orientation: orientation === 'horizontal' ? orientation : '',
      view: mode,
      era: mode === 'era' || chapter !== chapters[0] ? chapter.id : '',
    })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
    renderedQuery = location.search;
  }
  function pushQuery(url) {
    range = control?.snapshot().domain || range;
    const state = { countryRange: range };
    history.replaceState(state, '');
    history.pushState(state, '', url);
  }
  function period({ from: a, to: b } = filters) {
    if (!a && !b) return null;
    const from = a ? Number(a) : 100,
      to = b ? Number(b) : 2100;
    if ((a && !/^\d{3,4}$/.test(a)) || (b && !/^\d{3,4}$/.test(b)) || from < 100 || to > 2100 || from > to)
      throw new Error('Use whole years from 100 to 2100, with From no later than To.');
    return [from, to + 1];
  }
  function filtered() {
    const q = normalize(filters.q),
      { lane } = filters,
      limits = period();
    return nodes.filter(
      (n) =>
        (!lane || n.lane_id === lane) &&
        (!q || normalize([n.title, n.summary, n.caveat, ...n.aliases].join(' ')).includes(q)) &&
        (!limits || !Number.isFinite(n.start_year) || (n.interval_end > limits[0] && n.start_year < limits[1])),
    );
  }
  function applyFilters(next, nextMode = mode) {
    try {
      period(next);
    } catch (error) {
      $('period-error').textContent = error.message;
      return false;
    }
    filters = next;
    mode = nextMode;
    range = null;
    history.replaceState(null, '');
    if (!draw()) return false;
    const id = location.hash.slice(1);
    if (mode === 'text' && byId.has(id)) showSelection(id, false);
    // Timeline keeps its open detail in place; only its filter notice changes.
    if (mode === 'timeline' && byId.has(id)) {
      for (const host of [sidebar, $('dialog-content')]) {
        const article = host.querySelector(':scope > article');
        if (article) filterNotice(article, id);
      }
      revealLinked();
    }
    return true;
  }
  function filterNotice(article, id) {
    article.querySelector(':scope > [data-filter-notice]')?.remove();
    if (!originals.get(id).hidden) return;
    const note = document.createElement('p');
    note.className = 'critical-note';
    note.dataset.filterNotice = '';
    note.textContent = 'Linked episode outside the current filters. Your filters have been preserved.';
    article.prepend(note);
  }
  function revealLinked() {
    const id = location.hash.slice(1);
    if (!control || !mountedTimelineIds.has(id) || control.selection()?.id === id) return false;
    control.reveal(id);
    return true;
  }
  function showContent(content, focus) {
    const target =
      mode === 'era'
        ? $('reading-selection')
        : mode === 'text'
          ? textSelection
          : matchMedia('(max-width:1099px)').matches
            ? $('dialog-content')
            : sidebar;
    // Selected clones share prefixed source IDs, so inactive copies must not linger in hidden panels.
    for (const other of detailHosts) if (other !== target) other.replaceChildren();
    target.replaceChildren(content);
    target.hidden = false;
    if (mode === 'era') $('reading-detail').hidden = false;
    if (target === $('dialog-content')) {
      if (!dialog.open) dialog.showModal();
      $('back-to-timeline').focus();
    } else {
      const title = target.querySelector('h3');
      if (title && focus) {
        title.tabIndex = -1;
        title.focus({ preventScroll: mode === 'timeline' });
      }
    }
  }
  // The unknown-link notice follows the current hash, so live navigation matches a fresh load of the same URL.
  function linkNotice() {
    const id = location.hash.slice(1);
    $('load-status').textContent =
      id && id !== 'record-list' && !byId.has(id)
        ? 'Unknown record link. Use Search or Text view to choose a historical episode.'
        : '';
  }
  function select(id, push = true, origin = document.activeElement, focus = true) {
    if (!byId.has(id)) return;
    trigger = origin;
    if (push && location.hash !== '#' + id) {
      const url = new URL(location.href);
      url.hash = id;
      pushQuery(url);
    }
    linkNotice();
    const nextChapter = chapterFor(id);
    if (nextChapter && nextChapter !== chapter) {
      if (mode === 'era') {
        if (!draw()) return;
        revealChapter();
      } else {
        chapter = nextChapter;
        updateQuery();
      }
    }
    showSelection(id, focus);
  }
  // Keep the toolbar in view with a linked Text record when both fit; otherwise start at the record.
  function revealRecord(article) {
    const box = article.getBoundingClientRect(),
      margin = parseFloat(getComputedStyle(article).scrollMarginTop) || 0,
      keep = Math.min(document.querySelector('.page-toolbar').getBoundingClientRect().top, box.top - margin) + scrollY,
      bottom = box.bottom + scrollY + margin;
    if (bottom - keep <= innerHeight) window.scrollTo(0, Math.max(0, bottom - innerHeight));
    else article.scrollIntoView({ block: 'start' });
  }
  function showSelection(id, focus) {
    const node = byId.get(id);
    selected = id;
    const original = originals.get(id);
    if (mode === 'text' && !original.hidden) {
      textSelection.hidden = true;
      textSelection.replaceChildren();
      if (focus) {
        revealRecord(original);
        original.focus({ preventScroll: true });
      }
      return;
    }
    const article = original.cloneNode(true);
    article.removeAttribute('id');
    for (const entry of article.querySelectorAll('.sources [id]')) entry.id = 'selected-' + entry.id;
    for (const marker of article.querySelectorAll('.citation-marker'))
      marker.setAttribute('href', '#selected-' + marker.hash.slice(1));
    article.hidden = false;
    article.querySelector('h3 a').replaceWith(document.createTextNode(node.title));
    filterNotice(article, id);
    showContent(article, focus);
    if (mode === 'era')
      $('episodes')
        .querySelectorAll('button')
        .forEach((button) => button.setAttribute('aria-pressed', button.dataset.event === id));
  }
  async function loadRenderer() {
    try {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = graphitiLoader;
        const timer = setTimeout(() => fail(new Error('Graphiti loader timed out')), 4000);
        function fail(error) {
          clearTimeout(timer);
          script.remove();
          reject(error);
        }
        script.onload = () => {
          clearTimeout(timer);
          resolve();
        };
        script.onerror = () => fail(new Error(`Graphiti loader did not load: ${script.src}`));
        document.head.append(script);
      });
      renderer = await window.loadTimelineRenderer();
    } catch (error) {
      renderer = { error };
    }
    if (mode !== 'timeline') return;
    const graphHadFocus = document.activeElement === graph;
    if (!draw() || !control) return;
    if (revealLinked()) window.scrollTo(0, 0);
    if (graphHadFocus) graph.querySelector('.gt-viewport')?.focus({ preventScroll: true });
  }
  function draw() {
    let visible;
    try {
      visible = filtered();
      $('period-error').textContent = '';
    } catch (error) {
      $('period-error').textContent = error.message;
      return false;
    }
    control?.destroy();
    control = null;
    mountedTimelineIds.clear();
    graph.classList.remove('graphiti-host');
    graph.replaceChildren();
    const ids = new Set(visible.map((n) => n.id));
    const linkedChapter = chapterFor(location.hash.slice(1));
    if (linkedChapter) chapter = linkedChapter;
    for (const [id, article] of originals) article.hidden = !ids.has(id);
    document.body.dataset.view = mode;
    $('timeline-panel').hidden = mode !== 'timeline';
    $('reading-panel').hidden = mode !== 'era';
    if (mode !== 'timeline' && dialog.open) dialog.close();
    if (mode !== 'timeline') {
      sidebar.hidden = true;
      sidebar.replaceChildren();
      $('dialog-content').replaceChildren();
    }
    if (mode !== 'era') $('reading-selection').replaceChildren();
    textSelection.hidden = true;
    textSelection.replaceChildren();
    for (const button of views) button.setAttribute('aria-pressed', button.dataset.historyView === mode);
    if (mode === 'era') drawReading(visible);
    $('record-list').hidden = mode !== 'text';
    $('text-empty').hidden = mode !== 'text' || visible.length > 0;
    $('orientation').hidden = mode !== 'timeline';
    $('orientation').setAttribute('aria-pressed', orientation === 'horizontal');
    linkNotice();
    if (mode === 'timeline') {
      if (!renderer) {
        graph.textContent = 'Loading timeline…';
        rendererLoad ??= loadRenderer();
      } else {
        try {
          if (renderer.error) throw renderer.error;
          graph.classList.add('graphiti-host');
          control = renderer.renderGraphiti({
            container: graph,
            entries: visible,
            period: range || period(),
            onNode: (id) => select(id, true, document.activeElement, false),
            name: graph.getAttribute('aria-label'),
            orientation,
            lanes: data.lanes.map(({ id, label }) => ({ id, title: label })),
            laneOf: (n) => n.lane_id,
            placementOf: ({ date }) => renderer.placementOf(date),
            label: (n) => n.title,
          });
          mountedTimelineIds = ids;
          graph.querySelector('.gt-viewport')?.setAttribute('aria-keyshortcuts', 'Shift+F2');
        } catch (error) {
          graph.classList.remove('graphiti-host');
          window.showGraphitiError(
            graph,
            'The timeline could not load or render. The complete sourced text remains in Text view.',
            error,
          );
        }
      }
    }
    updateQuery();
    return true;
  }
  function drawReading(visible) {
    const index = chapters.indexOf(chapter),
      ids = new Set(visible.map((n) => n.id));
    $('chapter-title').textContent = chapter.title;
    $('chapter-summary').textContent = chapter.summary || '';
    $('chapter-summary').hidden = !chapter.summary;
    $('previous-chapter').disabled = index === 0;
    $('next-chapter').disabled = index === chapters.length - 1;
    $('chapters')
      .querySelectorAll('a')
      .forEach((link) => {
        if (link.dataset.chapter === chapter.id) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
    const events = chapter.events.map((id) => byId.get(id)).filter((n) => ids.has(n.id));
    $('episode-empty').hidden = events.length > 0;
    $('episodes').replaceChildren(
      ...events.map((n) => {
        const button = document.createElement('button'),
          meta = document.createElement('span'),
          title = document.createElement('strong');
        button.dataset.event = n.id;
        button.setAttribute('aria-controls', 'reading-detail');
        meta.textContent = dates.label(n.date) + ' / ' + n.tradition_family;
        title.textContent = n.title;
        button.append(meta, title);
        button.onclick = () => select(n.id);
        return button;
      }),
    );
    $('size-evidence')
      ?.querySelectorAll('[data-size-chapter]')
      .forEach((section) => (section.hidden = section.dataset.sizeChapter !== chapter.id));
    const linkedId = location.hash.slice(1);
    const id = chapter.events.includes(linkedId)
      ? linkedId
      : events.find((n) => n.id === chapter.feature)?.id || events[0]?.id;
    if (id) showSelection(id, false);
    else {
      selected = null;
      $('reading-selection').replaceChildren();
      $('reading-detail').hidden = true;
    }
  }
  function changeChapter(next) {
    chapter = next;
    selected = null;
    const url = new URL(location.href);
    url.searchParams.set('era', chapter.id);
    url.hash = '';
    pushQuery(url);
    draw();
    $('chapter-title').focus();
    revealChapter();
  }
  function revealChapter() {
    const current = $('chapters').querySelector('[aria-current]');
    if (current) $('chapters').scrollLeft = current.offsetLeft - $('chapters').offsetLeft;
  }
  function changeView(next) {
    if (mode === next || !document.body.dataset.view) return;
    mode = next;
    const url = new URL(location.href);
    url.searchParams.set('view', mode);
    pushQuery(url);
    if (!draw()) return;
    const id = location.hash.slice(1);
    if (mode === 'era') {
      const heading = byId.has(id) && $('reading-selection').querySelector('h3');
      if (heading) heading.tabIndex = -1;
      (heading || $('chapter-title')).focus();
      revealChapter();
    } else if (byId.has(id)) {
      select(id, false);
      if (mode === 'timeline') revealLinked();
    } else if (mode === 'text') $('record-list').focus();
    else (graph.querySelector('.gt-viewport') || graph).focus({ preventScroll: true });
  }
  $('history-views').hidden = false;
  for (const button of views) button.onclick = () => changeView(button.dataset.historyView);
  $('read-record-in-text').onclick = () => changeView('text');
  for (const link of $('chapters').querySelectorAll('a'))
    link.onclick = (event) => {
      event.preventDefault();
      changeChapter(chapters.find((c) => c.id === link.dataset.chapter));
    };
  $('previous-chapter').onclick = () => changeChapter(chapters[chapters.indexOf(chapter) - 1]);
  $('next-chapter').onclick = () => changeChapter(chapters[chapters.indexOf(chapter) + 1]);
  $('back-to-episodes').onclick = () => {
    const button = [...$('episodes').querySelectorAll('button')].find((b) => b.dataset.event === selected);
    (button || $('chapter-title')).focus();
  };
  const panels = [
    ['search-toggle', 'search-panel'],
    ['filters-toggle', 'filters-panel'],
    ['info-toggle', 'scope-info'],
  ];
  for (const [button, panel] of panels) {
    $(button).onclick = () => {
      const open = $(panel).hidden;
      for (const [other, otherPanel] of panels) {
        $(otherPanel).hidden = other !== button || !open;
        $(other).setAttribute('aria-expanded', other === button && open);
      }
      if (open) ($(panel).querySelector('input,select') || $(panel).querySelector('h2')).focus({ preventScroll: true });
    };
    $(panel).addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        $(panel).hidden = true;
        $(button).setAttribute('aria-expanded', 'false');
        $(button).focus();
      }
    });
  }
  $('search-panel').onsubmit = (event) => {
    event.preventDefault();
    if (applyFilters({ ...filters, q: $('search').value.trim() }, 'text')) {
      $('search-panel').hidden = true;
      $('search-toggle').setAttribute('aria-expanded', 'false');
      $('record-list').focus({ preventScroll: true });
    }
  };
  $('filters-panel').onsubmit = (event) => {
    event.preventDefault();
    applyFilters({ ...filters, lane: $('lane').value, from: $('year-from').value, to: $('year-to').value });
  };
  $('reset').onclick = () => {
    $('search').value = '';
    $('lane').value = '';
    $('year-from').value = '';
    $('year-to').value = '';
    applyFilters({ q: '', lane: '', from: '', to: '' });
  };
  $('orientation').onclick = () => {
    orientation = orientation === 'vertical' ? 'horizontal' : 'vertical';
    control?.setOrientation(orientation);
    $('orientation').setAttribute('aria-pressed', orientation === 'horizontal');
    updateQuery();
  };
  function showText() {
    mode = 'text';
    const url = new URL(location.href);
    url.hash = 'record-list';
    pushQuery(url);
    draw();
    $('record-list').focus();
  }
  document.querySelector('.skip-link').onclick = (event) => {
    if (!document.body.dataset.view) return;
    event.preventDefault();
    showText();
  };
  function focusChart() {
    const fallback = graph.querySelector('.gt-viewport');
    // Clearing a selection can redraw Graphiti's list rows; return focus to the replacement row.
    const action = !trigger?.isConnected && trigger?.dataset?.gtAction;
    const replacement =
      action && [...graph.querySelectorAll('[data-gt-action]')].find((el) => el.dataset.gtAction === action);
    const origin =
      trigger?.isConnected && trigger !== document.body && !dialog.contains(trigger) && trigger.checkVisibility();
    (origin ? trigger : replacement || fallback || graph).focus({ preventScroll: true });
  }
  // Graphiti uses unmodified F2 to focus the selected cluster's members.
  const isEvidenceShortcut = (event) =>
    event.key === 'F2' && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
  graph.addEventListener(
    'keydown',
    (event) => {
      if (!isEvidenceShortcut(event) || sidebar.hidden) return;
      const heading = sidebar.querySelector('h3');
      if (!heading) return;
      event.preventDefault();
      event.stopPropagation();
      trigger = document.activeElement;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    },
    true,
  );
  sidebar.addEventListener('keydown', (event) => {
    if (!isEvidenceShortcut(event) || mode !== 'timeline') return;
    event.preventDefault();
    focusChart();
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link?.matches('.citation-marker')) {
      const id = link.hash.slice(1),
        scope = link.closest(
          '#selection, #reading-selection, #dialog-content, #text-selection, #record-list > article',
        ),
        target = scope?.querySelector('#' + CSS.escape(id)) || document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      for (let parent = target.parentElement; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      target.focus();
      return;
    }
    if (!link || !byId.has(link.hash.slice(1))) return;
    event.preventDefault();
    select(link.hash.slice(1), true, link);
  });
  function dismissTimelineDetail() {
    const url = new URL(location.href);
    if (selected && url.hash === '#' + selected) {
      url.hash = '';
      history.replaceState(history.state, '', url);
    }
    selected = null;
    dialog.close();
    $('dialog-content').replaceChildren();
    // Graphiti only reports changed selections; clear this one so the same entry reopens.
    control?.clearSelection();
    focusChart();
  }
  $('back-to-timeline').onclick = dismissTimelineDetail;
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismissTimelineDetail();
  });
  dialog.addEventListener('close', () => {
    if (mode === 'era') {
      const button = [...$('episodes').querySelectorAll('button')].find((b) => b.dataset.event === selected);
      (button || $('chapter-title')).focus();
      return;
    }
    if (mode === 'text') {
      // Text view may already have focused the linked record; only restore focus if it was lost.
      if (document.activeElement === document.body && trigger?.isConnected && trigger.checkVisibility())
        trigger.focus();
      return;
    }
  });
  function restore() {
    const detailHadFocus =
      detailHosts.some((host) => host.contains(document.activeElement)) || dialog.contains(document.activeElement);
    if (location.search !== renderedQuery) {
      readQuery();
      range = history.state?.countryRange || null;
      if (!draw()) return;
    }
    if (location.hash === '#record-list') {
      range = control?.snapshot().domain || range;
      mode = 'text';
      if (draw()) $('record-list').focus();
      return;
    }
    const id = location.hash.slice(1);
    if (mode === 'timeline' && control?.selection() && !mountedTimelineIds.has(id)) control.clearSelection();
    if (byId.has(id)) {
      select(id, false);
      if (mode === 'timeline') revealLinked();
    } else {
      linkNotice();
      selected = null;
      const dialogWasOpen = dialog.open;
      if (dialogWasOpen) dialog.close();
      for (const host of detailHosts) host.replaceChildren();
      sidebar.hidden = true;
      textSelection.hidden = true;
      if (mode === 'era') drawReading(filtered());
      else if (detailHadFocus || dialogWasOpen) {
        // History traversal can restore focus after popstate, including to a removed detail.
        requestAnimationFrame(() => {
          const active = document.activeElement;
          if (byId.has(location.hash.slice(1)) || (active !== document.body && !dialog.contains(active))) return;
          if (mode === 'text') $('record-list').focus({ preventScroll: true });
          if (mode === 'timeline' && !dialog.open)
            (graph.querySelector('.gt-viewport') || graph).focus({ preventScroll: true });
        });
      }
    }
    // History traversal can restore focus after popstate; focus the rendered Era context afterward.
    if (mode === 'era')
      requestAnimationFrame(() => {
        if (mode !== 'era') return;
        const target = id && byId.has(id) ? $('reading-selection').querySelector('h3') : $('chapter-title');
        if (target) {
          target.tabIndex = -1;
          target.focus();
        }
      });
  }
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  $('enhanced-actions').hidden = false;
  // Without JavaScript the scope notes stay visible; with it they open from Info.
  $('scope-info').hidden = true;
  $('info-toggle').hidden = false;
  readQuery();
  if (!draw()) {
    // Keep malformed deep-link bounds visible for correction; never silently normalize them.
    $('record-list').hidden = false;
    $('filters-panel').hidden = false;
    $('filters-toggle').setAttribute('aria-expanded', 'true');
  }
  if (location.hash) {
    restore();
    // The browser re-applies its own fragment scroll while the page loads; keep the toolbar in view afterward.
    if (mode === 'text' && document.readyState !== 'complete')
      addEventListener(
        'load',
        () => {
          const article = originals.get(location.hash.slice(1));
          if (mode === 'text' && article && !article.hidden && document.activeElement === article)
            revealRecord(article);
        },
        { once: true },
      );
  }
  if (mode === 'era') revealChapter();
})();
