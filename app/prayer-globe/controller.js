(() => {
  'use strict';
  const model = window.PrayerGlobeModel;
  const loadStatus = document.getElementById('globe-load-status');
  const loadAction = document.getElementById('globe-load-action');
  const script = document.currentScript;
  const controlModuleURL = new URL(script.dataset.src, script.src);
  let releaseExpired = false;
  loadAction.addEventListener('click', () => {
    if (releaseExpired) location.reload();
    else loadData();
  });
  loadData();

  async function loadData() {
    loadAction.disabled = true;
    loadStatus.textContent = 'Loading places and briefings…';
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
      releaseExpired = error?.status === 409;
      loadStatus.textContent = releaseExpired ? error.message : 'Unable to load the globe and briefings.';
      loadStatus.classList.remove('visually-hidden');
      loadAction.textContent = releaseExpired ? 'Reload page' : 'Retry';
      loadAction.disabled = false;
      loadAction.hidden = false;
      return;
    }
    document.getElementById('place-list').innerHTML = rendered.directory;
    document.getElementById('globe-methods').innerHTML = rendered.methods;
    const wasRetry = !loadAction.hidden;
    loadAction.hidden = true;
    loadStatus.classList.add('visually-hidden');
    loadStatus.textContent = 'Loading globe…';
    start(data, rendered);
    document.documentElement.dataset.globeData = 'service';
    if (wasRetry) document.getElementById('place-search').focus();
  }

  function start(data, rendered) {
    const body = document.body;
    const stage = document.getElementById('globe');
    const loading = document.getElementById('globe-loading');
    const controls = stage.querySelector('.globe-controls');
    const toolbar = document.getElementById('globe-toolbar');
    const directory = document.getElementById('directory');
    const sheetHeader = document.getElementById('briefing-sheet-header');
    const sheetToggle = document.getElementById('briefing-sheet-toggle');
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
    const profiles = document.getElementById('profiles');
    const searchable = [
      ...roster.countries.map((c) => ({ ...c, type: 'country' })),
      ...roster.cities.map((c) => ({ ...c, type: 'city', countryName: countries.get(c.countryId).name })),
    ];
    const DEFAULT_VIEW = { longitude: 40, latitude: 20, zoom: 1 };
    let selected = null;
    let mode = 'prayer';

    const options = {
      features: data.features,
      coveredFeatureIds: roster.countries.map((c) => c.featureId),
      cities: roster.cities,
      view: DEFAULT_VIEW,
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
        const disabled = motion.matches;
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
    toolbar.inert = false;
    directory.hidden = false;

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

    function setBriefingSize(size) {
      const expanded = size === 'expanded';
      body.dataset.briefingSize = expanded ? 'expanded' : 'compact';
      sheetToggle.setAttribute('aria-expanded', String(expanded));
      sheetToggle.textContent = expanded ? 'More globe' : 'More reading';
    }

    function select(id, { push = false, focus = false, move = false, instant = false } = {}) {
      const found = placeOf(id);
      if (!found) return deselect({ push: false });
      if (id !== selected) {
        const today = model.todayISO();
        profiles.innerHTML = rendered.profile(found.place, found.type, today);
        profiles.firstElementChild.classList.add('is-selected');
        setBriefingSize('expanded');
        for (const node of profiles.querySelectorAll('.freshness[data-event-date]')) {
          const state = model.freshness(node.dataset.eventDate, today);
          node.textContent = state.label;
          node.dataset.state = state.state;
        }
      }
      selected = id;
      directory.hidden = true;
      sheetHeader.hidden = false;
      closeButton.hidden = false;
      body.classList.add('has-selection');
      if (view) syncGlobeSelection(found, move, instant);
      if (push) history.pushState({ place: id }, '', model.stateURL(location.pathname, location.search, mode, id));
      document.getElementById('briefing').scrollTop = 0;
      if (focus) profiles.querySelector('h2').focus({ preventScroll: true });
    }

    function syncGlobeSelection(found, move, instant) {
      const country = found.type === 'country' ? found.place : countries.get(found.place.countryId);
      view.setSelection(country.featureId, found.type === 'city' ? found.place.id : null);
      view.setSpinning(false);
      if (move) {
        const current = view.getView();
        if (found.type === 'city')
          view.animateTo(
            { longitude: found.place.longitude, latitude: found.place.latitude, zoom: Math.max(current.zoom, 3) },
            instant,
          );
        else
          view.animateTo(
            { longitude: country.centre[0], latitude: country.centre[1], zoom: Math.max(current.zoom, 1.3) },
            instant,
          );
      }
    }

    function deselect({ push = true, focusTarget = null } = {}) {
      selected = null;
      profiles.replaceChildren();
      directory.hidden = false;
      sheetHeader.hidden = true;
      closeButton.hidden = true;
      body.classList.remove('has-selection');
      body.removeAttribute('data-briefing-size');
      view?.setSelection(null, null);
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
      if (
        !link ||
        event.defaultPrevented ||
        event.button ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return;
      const id = link.dataset.placeLink;
      if (id) {
        event.preventDefault();
        link.closest('dialog[open]')?.close('navigate');
        select(id, { push: true, focus: true, move: true });
      }
    });
    for (const button of document.querySelectorAll('[data-mode-choice]'))
      button.addEventListener('click', () => setMode(button.dataset.modeChoice));
    sheetToggle.addEventListener('click', () =>
      setBriefingSize(body.dataset.briefingSize === 'expanded' ? 'compact' : 'expanded'),
    );
    closeButton.addEventListener('click', () => {
      const previous = selected;
      deselect();
      const link = directory.querySelector(`[data-place-link="${previous}"]:not([hidden])`);
      (link || searchInput).focus();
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
    async function mountGlobe(settleInitialLink) {
      try {
        const { createGraphitiGlobe } = await import(controlModuleURL);
        view = createGraphitiGlobe(document.getElementById('globe-mount'), options);
        loading.hidden = true;
      } catch (error) {
        console.error('Unable to load the interactive globe:', error);
        document.getElementById('globe-renderer-error').textContent =
          'The interactive globe is unavailable. Use search or the place list to open any briefing.';
        return;
      } finally {
        loadStatus.textContent = '';
      }
      controls.hidden = false;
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
      motion.addEventListener('change', () => {
        if (motion.matches) view.setSpinning(false);
        options.onSpinChange(view.isSpinning());
      });
      if (selected) syncGlobeSelection(placeOf(selected), true, true);
      else view.setSpinning(!motion.matches);
      options.onSpinChange(view.isSpinning());
      settleInitialLink?.();
      document.documentElement.dataset.globeRenderer = 'graphiti';
      window.prayerGlobeView = view;
    }
    // A fragment names a place, or an element inside one place's briefing (an item or section).
    function placeForFragment(fragment) {
      return placeOf(fragment) ? fragment : rendered.fragments.get(fragment);
    }

    function reveal(fragment) {
      const target = fragment !== selected ? document.getElementById(fragment) : null;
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
        if (found !== selected) select(found);
        reveal(state.place);
      } else if (!state.place && selected) deselect({ push: false });
    });
    applySearch();
    const initial = model.parseState(location.search, location.hash);
    setMode(initial.mode || 'prayer', { replace: false, announceChange: false });
    const initialPlace = placeForFragment(initial.place);
    let settleInitialLink;
    if (initialPlace) {
      select(initialPlace);
      history.replaceState({ place: initialPlace }, '', location.href);
      const initialURL = location.href;
      // Reposition a deep link after layout changes, without jumping back after navigation.
      settleInitialLink = () => {
        if (location.href !== initialURL) return;
        reveal(initial.place);
      };
      settleInitialLink();
      if (document.readyState === 'complete') setTimeout(settleInitialLink, 0);
      else addEventListener('load', () => setTimeout(settleInitialLink, 0), { once: true });
    } else {
      history.replaceState({ place: null }, '', location.href);
    }
    mountGlobe(settleInitialLink);
  }
})();
