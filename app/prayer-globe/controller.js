(() => {
  'use strict';
  const model = window.PrayerGlobeModel;
  const canvas = document.getElementById('globe-canvas');
  const loadStatus = document.getElementById('globe-load-status');
  const retry = document.getElementById('globe-retry');
  const script = document.currentScript;
  const controlModuleURL = new URL(script.dataset.src, script.src);
  const GRAPHITI_TIMEOUT_MS = 4000;
  retry.addEventListener('click', loadData);
  loadData();

  async function loadControl() {
    if (new URLSearchParams(location.search).get('renderer') === 'legacy') return;
    let timer;
    try {
      const { createGraphitiGlobe } = await Promise.race([
        import(controlModuleURL),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Graphiti Globe assets timed out')), GRAPHITI_TIMEOUT_MS);
        }),
      ]);
      return createGraphitiGlobe;
    } catch (error) {
      console.warn('Graphiti Globe unavailable; using the legacy renderer:', error);
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadData() {
    retry.disabled = true;
    loadStatus.textContent = 'Loading globe and briefings…';
    let data, rendered;
    try {
      const response = await window.ContentClient.fetchContent('prayer-globe', 'Unable to load globe data.', {
        credentials: 'omit',
        signal: AbortSignal.timeout(15000),
      });
      data = await response.json();
      if (data?.schemaVersion !== 2 || !Array.isArray(data.features) || !data.features.length)
        throw new Error('Unexpected Globe data format');
      rendered = window.PrayerGlobeRender.renderContent(data);
    } catch (error) {
      console.error('Unable to load Globe data:', error);
      loadStatus.textContent = 'Unable to load the globe and briefings.';
      retry.disabled = false;
      retry.hidden = false;
      return;
    }
    const createGraphitiGlobe = await loadControl();
    document.getElementById('place-list').innerHTML = rendered.directory;
    document.getElementById('profiles').innerHTML = rendered.profiles;
    document.getElementById('globe-methods').innerHTML = rendered.methods;
    document.getElementById('directory').hidden = false;
    const wasRetry = !retry.hidden;
    retry.hidden = true;
    loadStatus.textContent = '';
    start(data, createGraphitiGlobe);
    document.documentElement.dataset.globeData = 'service';
    if (wasRetry) document.getElementById('place-search').focus();
  }

  function start(data, createGraphitiGlobe) {
    const body = document.body;
    const stage = document.getElementById('globe');
    const toolbar = document.getElementById('globe-toolbar');
    const directory = document.getElementById('directory');
    const closeButton = document.getElementById('close-briefing');
    const searchInput = document.getElementById('place-search');
    const searchStatus = document.getElementById('search-status');
    const status = document.getElementById('globe-status');
    const tooltip = document.getElementById('globe-tooltip');
    const spinButton = document.getElementById('spin-toggle');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const roster = data.places;
    const countries = new Map(roster.countries.map((c) => [c.id, c]));
    const cities = new Map(roster.cities.map((c) => [c.id, c]));
    const byFeature = new Map(roster.countries.map((c) => [c.featureId, c]));
    const articles = new Map([...document.querySelectorAll('article.profile')].map((a) => [a.id, a]));
    const searchable = [
      ...roster.countries.map((c) => ({ ...c, type: 'country' })),
      ...roster.cities.map((c) => ({ ...c, type: 'city', countryName: countries.get(c.countryId).name })),
    ];
    const DEFAULT_VIEW = { lambda: 40, phi: 20, scale: 1 };
    let selected = null;
    let mode = 'prayer';
    let graphiti = false;

    body.classList.add('globe-enhanced');
    stage.hidden = false;
    toolbar.hidden = false;

    // Freshness depends on the viewer's date, not the build date.
    const today = model.todayISO();
    for (const node of document.querySelectorAll('.freshness[data-event-date]')) {
      const state = model.freshness(node.dataset.eventDate, today);
      node.textContent = state.label;
      node.dataset.state = state.state;
    }
    for (const node of document.querySelectorAll('.review-state[data-reviewed]')) {
      const state = model.reviewState(node.dataset.reviewed, today);
      node.textContent = state.label;
      node.dataset.state = state.state;
    }

    const options = {
      features: data.features,
      coveredFeatureIds: roster.countries.map((c) => c.featureId),
      cities: roster.cities,
      ...DEFAULT_VIEW,
      reducedMotion: () => motion.matches,
      onSelect(target) {
        if (target.type === 'city') return select(target.id, { push: true, focus: true });
        const country = byFeature.get(target.id);
        if (country) select(country.id, { push: true, focus: true });
        else announce(`${target.name}: no briefing yet.`);
      },
      onHover(target, event) {
        if (!target || !event) {
          tooltip.hidden = true;
          return;
        }
        const place = target.type === 'city' ? cities.get(target.id) : byFeature.get(target.id);
        tooltip.textContent = place ? place.name : `${target.name} · no briefing yet`;
        const rect = stage.getBoundingClientRect();
        tooltip.style.left = event.clientX - rect.left + 12 + 'px';
        tooltip.style.top = event.clientY - rect.top + 12 + 'px';
        tooltip.hidden = false;
      },
      onSpinChange(spinning) {
        const disabled = graphiti && motion.matches;
        spinButton.setAttribute('aria-pressed', String(spinning));
        spinButton.disabled = disabled;
        if (disabled) {
          spinButton.title = 'Automatic rotation is disabled by the reduced motion setting';
          spinButton.setAttribute('aria-description', spinButton.title);
        } else {
          spinButton.title = spinning ? 'Pause rotation' : 'Start rotation';
          spinButton.removeAttribute('aria-description');
        }
      },
    };
    let view;
    if (createGraphitiGlobe) {
      try {
        view = createGraphitiGlobe(canvas, options);
        graphiti = true;
      } catch (error) {
        console.warn('Graphiti Globe could not start; using the legacy renderer:', error);
      }
    }
    document.documentElement.dataset.globeRenderer = graphiti ? 'graphiti' : 'legacy';
    view ??= window.PrayerGlobe.create(canvas, options);
    window.prayerGlobeView = view;

    function announce(text) {
      status.textContent = '';
      setTimeout(() => (status.textContent = text), 30);
    }

    function setMode(next, { replace = true, announceChange = true } = {}) {
      mode = model.MODES.includes(next) ? next : 'prayer';
      body.dataset.mode = mode;
      for (const button of document.querySelectorAll('[data-mode-choice]'))
        button.setAttribute('aria-pressed', String(button.dataset.modeChoice === mode));
      if (replace)
        history.replaceState(history.state, '', model.stateURL(location.pathname, location.search, mode, selected));
      if (announceChange) announce(mode === 'prayer' ? 'Christian prayer mode' : 'World overview mode');
    }

    function placeOf(id) {
      if (countries.has(id)) return { type: 'country', place: countries.get(id) };
      if (cities.has(id)) return { type: 'city', place: cities.get(id) };
      return null;
    }

    function select(id, { push = false, focus = false, move = false, instant = false } = {}) {
      const found = placeOf(id);
      if (!found) return deselect({ push: false });
      selected = id;
      for (const [key, article] of articles) article.classList.toggle('is-selected', key === id);
      directory.hidden = true;
      closeButton.hidden = false;
      body.classList.add('has-selection');
      const country = found.type === 'country' ? found.place : countries.get(found.place.countryId);
      view.setSelection(country.featureId, found.type === 'city' ? id : null);
      view.setSpinning(false);
      if (move) {
        const current = view.getView();
        if (found.type === 'city')
          view.animateTo(
            { lambda: found.place.longitude, phi: found.place.latitude, scale: Math.max(current.scale, 3) },
            instant,
          );
        else
          view.animateTo(
            { lambda: country.centre[0], phi: country.centre[1], scale: Math.max(current.scale, 1.3) },
            instant,
          );
      }
      if (push) history.pushState({ place: id }, '', model.stateURL(location.pathname, location.search, mode, id));
      document.getElementById('briefing').scrollTop = 0;
      if (focus)
        articles
          .get(id)
          .querySelector('h2')
          .focus({ preventScroll: !matchMedia('(max-width: 820px)').matches });
    }

    function deselect({ push = true, focusTarget = null } = {}) {
      selected = null;
      for (const article of articles.values()) article.classList.remove('is-selected');
      directory.hidden = false;
      closeButton.hidden = true;
      body.classList.remove('has-selection');
      view.setSelection(null, null);
      if (push) history.pushState({ place: null }, '', model.stateURL(location.pathname, location.search, mode, null));
      if (focusTarget) focusTarget.focus();
    }

    function applySearch() {
      const matches = model.search(searchable, searchInput.value);
      const set = new Set(matches);
      for (const link of directory.querySelectorAll('[data-place-link]'))
        link.hidden = !set.has(link.dataset.placeLink);
      for (const row of directory.querySelectorAll('li'))
        row.hidden = ![...row.querySelectorAll('[data-place-link]')].some((link) => !link.hidden);
      searchStatus.textContent = searchInput.value.trim()
        ? `${matches.length} ${matches.length === 1 ? 'place matches' : 'places match'} “${searchInput.value.trim()}”.`
        : `${countries.size} countries and their largest cities.`;
      return matches;
    }

    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-place-link]');
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const id = link.dataset.placeLink;
      if (id) {
        event.preventDefault();
        select(id, { push: true, focus: true, move: true });
      }
    });
    for (const button of document.querySelectorAll('[data-mode-choice]'))
      button.addEventListener('click', () => setMode(button.dataset.modeChoice));
    closeButton.addEventListener('click', () => {
      const previous = selected;
      deselect();
      const link = directory.querySelector(`[data-place-link="${previous}"]`);
      (link || directory.querySelector('h2')).focus();
    });
    searchInput.addEventListener('input', () => {
      if (selected) deselect({ push: true });
      applySearch();
    });
    searchInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      const [first] = applySearch();
      if (first) {
        event.preventDefault();
        select(first, { push: true, focus: true, move: true });
      }
    });
    spinButton.addEventListener('click', () => view.setSpinning(!view.isSpinning()));
    document.getElementById('zoom-in').addEventListener('click', () => view.zoomBy(1.5));
    document.getElementById('zoom-out').addEventListener('click', () => view.zoomBy(1 / 1.5));
    document.getElementById('reset-view').addEventListener('click', () => {
      view.setSpinning(false);
      view.animateTo(DEFAULT_VIEW);
    });
    document.getElementById('show-list').addEventListener('click', () => {
      if (selected) deselect();
      searchInput.focus();
    });
    // A fragment names a place, or an element inside one place's briefing (an item or section).
    function placeForFragment(fragment) {
      if (!fragment) return null;
      if (placeOf(fragment)) {
        const target = matchMedia('(max-width: 820px)').matches ? articles.get(fragment).querySelector('h2') : null;
        return { place: fragment, target };
      }
      const target = document.getElementById(fragment);
      const article = target && target.closest('article.profile');
      return article ? { place: article.id, target } : null;
    }

    function reveal(target) {
      if (!target) return;
      for (
        let disclosure = target.closest('details');
        disclosure;
        disclosure = disclosure.parentElement.closest('details')
      )
        disclosure.open = true;
      target.scrollIntoView({ block: 'nearest' });
    }

    addEventListener('popstate', () => {
      const state = model.parseState(location.search, location.hash);
      setMode(state.mode || 'prayer', { replace: false, announceChange: false });
      const found = placeForFragment(state.place);
      if (found) {
        if (found.place !== selected) select(found.place);
        reveal(found.target);
      } else if (!state.place && selected) deselect({ push: false });
      // Other page fragments such as #about keep the open briefing.
    });
    motion.addEventListener?.('change', () => {
      if (motion.matches) view.setSpinning(false);
      options.onSpinChange(view.isSpinning());
    });
    options.onSpinChange(view.isSpinning());

    applySearch();
    const initial = model.parseState(location.search, location.hash);
    setMode(initial.mode || 'prayer', { replace: false, announceChange: false });
    const start = placeForFragment(initial.place);
    if (start) {
      select(start.place, { move: true, instant: true });
      history.replaceState({ place: start.place }, '', location.href);
      // The fragment jumps to the article; keep the globe in view where the briefing sits beside it.
      const settle = () => {
        if (!matchMedia('(max-width: 820px)').matches) scrollTo(0, 0);
        reveal(start.target);
      };
      settle();
      if (document.readyState === 'complete') setTimeout(settle, 0);
      else addEventListener('load', () => setTimeout(settle, 0), { once: true });
    } else {
      history.replaceState({ place: null }, '', location.href);
      view.setSpinning(!motion.matches);
    }
  }
})();
