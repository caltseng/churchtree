'use strict';

(() => {
  const content = foundationContent;
  const reader = document.querySelector('#reader-view');
  const states = new Map();
  let readerId = '';
  const escape = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
    );
  const href = (id) => `explore.html#${id}`;
  const external = (url, label, className = '') =>
    `<a class="${className}" href="${escape(url)}" target="_blank" rel="noopener">${escape(label)} <span aria-hidden="true">↗</span></a>`;
  const pageLink = (id, label, className = 'text-link') =>
    `<a class="${className}" href="${href(id)}">${escape(label)} <span aria-hidden="true">↗</span></a>`;
  const photo = (id) => {
    const result = content.photos.find((item) => item.id === id);
    if (!result) throw new Error(`Unknown Pink photo: ${id}`);
    return result;
  };
  const image = (id, className = '', loading = 'lazy') => {
    const item = photo(id);
    const source = reader ? `src="${item.file}" loading="${loading}"` : `data-visible-src="${item.file}"`;
    return `<img class="${className}" ${source} alt="${escape(item.alt)}" width="${item.width}" height="${item.height}">`;
  };
  const date = (value) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${value}T12:00:00Z`),
    );
  const sourceLine = (item) =>
    `<details class="content-info source-info"><summary aria-label="Info and references for this page">Info</summary>${(item.info || []).map((text) => `<p>${escape(text)}</p>`).join('')}<p>${external(item.source, 'Original page')}${(item.additionalSources || []).map((url) => ` · ${external(url, 'Related page')}`).join('')}</p></details>`;
  const newsCard = (item) =>
    `<a class="library-card news-card" href="${href(item.id)}" data-collection-card data-category="${item.kind}" data-topics="${item.topics.join(' ')}" data-search="${escape(`${item.title} ${item.intro} ${item.author || ''}`)}">${image(item.photo, 'library-source-photo')}<span class="eyebrow">${item.kind === 'story' ? 'STORY' : 'ANNOUNCEMENT'} / <time datetime="${item.date}">${escape(date(item.date))}</time></span><strong>${escape(item.title)}</strong><p>${escape(item.intro)}</p><span class="library-card-footer">Read the story <b aria-hidden="true">↗</b></span></a>`;
  const clubCard = (item) =>
    `<article class="club-card" data-collection-card data-category="${escape(item.category)}" data-search="${escape(`${item.name} ${item.copy}`)}">${item.photo ? image(item.photo, 'club-photo') : `<span class="club-mark" aria-hidden="true">${escape(item.name.charAt(0))}</span>`}<p class="eyebrow">${escape(item.category)}</p><h3>${escape(item.name)}</h3><p>${escape(item.copy)}</p>${pageLink(item.related, 'Explore the connection')}</article>`;
  const photoCard = (item) =>
    `<button class="photo-card" data-photo="${escape(item.id)}" data-collection-card data-category="${escape(item.category)}" data-search="${escape(`${item.caption} ${item.alt}`)}" aria-label="View photo: ${escape(item.caption)}">${image(item.id)}<span>${escape(item.caption)} <b aria-hidden="true">↗</b></span></button>`;
  const toolbar = (label, filters, searchable = true) =>
    `<div class="collection-toolbar">${searchable ? `<label class="collection-search">${escape(label)}<input type="search" data-collection-search placeholder="Type to explore…" autocomplete="off"></label>` : ''}<div class="collection-filters" role="group" aria-label="${escape(label)} categories">${filters.map(([key, title]) => `<button data-collection-filter="${escape(key)}" aria-pressed="${key === 'all'}">${escape(title)}</button>`).join('')}</div><p data-collection-count role="status"></p><button class="clear-collection" data-collection-reset hidden>Clear filters ×</button></div>`;
  const empty =
    '<p class="collection-empty" data-collection-empty hidden>No matches. Try another word or clear the filters.</p>';
  const documents = () =>
    `<div class="document-grid">${content.documents.map((item) => `<article class="document-card"><span class="eyebrow">${escape(item.format)}</span><h3>${escape(item.title)}</h3><p>${escape(item.description)}</p>${external(item.url, 'Open original PDF', 'text-link')}${item.note ? `<details><summary>Accessibility information</summary><p>${escape(item.note)}</p></details>` : ''}</article>`).join('')}</div>`;
  /*
   * Social paths: Bootstrap Icons v1.11.3, https://github.com/twbs/icons/tree/v1.11.3
   * The MIT License (MIT)
   * Copyright (c) 2019-2024 The Bootstrap Authors
   *
   * Permission is hereby granted, free of charge, to any person obtaining a copy
   * of this software and associated documentation files (the "Software"), to deal
   * in the Software without restriction, including without limitation the rights
   * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   * copies of the Software, and to permit persons to whom the Software is
   * furnished to do so, subject to the following conditions:
   *
   * The above copyright notice and this permission notice shall be included in
   * all copies or substantial portions of the Software.
   *
   * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
   * THE SOFTWARE.
   */
  const socialIcons = {
    facebook:
      'M16 8.049c0-4.446-3.582-8.05-8-8.05C3.58 0-.002 3.603-.002 8.05c0 4.017 2.926 7.347 6.75 7.951v-5.625h-2.03V8.05H6.75V6.275c0-2.017 1.195-3.131 3.022-3.131.876 0 1.791.157 1.791.157v1.98h-1.009c-.993 0-1.303.621-1.303 1.258v1.51h2.218l-.354 2.326H9.25V16c3.824-.604 6.75-3.934 6.75-7.951',
    instagram:
      'M8 0C5.829 0 5.556.01 4.703.048 3.85.088 3.269.222 2.76.42a3.9 3.9 0 0 0-1.417.923A3.9 3.9 0 0 0 .42 2.76C.222 3.268.087 3.85.048 4.7.01 5.555 0 5.827 0 8.001c0 2.172.01 2.444.048 3.297.04.852.174 1.433.372 1.942.205.526.478.972.923 1.417.444.445.89.719 1.416.923.51.198 1.09.333 1.942.372C5.555 15.99 5.827 16 8 16s2.444-.01 3.298-.048c.851-.04 1.434-.174 1.943-.372a3.9 3.9 0 0 0 1.416-.923c.445-.445.718-.891.923-1.417.197-.509.332-1.09.372-1.942C15.99 10.445 16 10.173 16 8s-.01-2.445-.048-3.299c-.04-.851-.175-1.433-.372-1.941a3.9 3.9 0 0 0-.923-1.417A3.9 3.9 0 0 0 13.24.42c-.51-.198-1.092-.333-1.943-.372C10.443.01 10.172 0 7.998 0zm-.717 1.442h.718c2.136 0 2.389.007 3.232.046.78.035 1.204.166 1.486.275.373.145.64.319.92.599s.453.546.598.92c.11.281.24.705.275 1.485.039.843.047 1.096.047 3.231s-.008 2.389-.047 3.232c-.035.78-.166 1.203-.275 1.485a2.5 2.5 0 0 1-.599.919c-.28.28-.546.453-.92.598-.28.11-.704.24-1.485.276-.843.038-1.096.047-3.232.047s-2.39-.009-3.233-.047c-.78-.036-1.203-.166-1.485-.276a2.5 2.5 0 0 1-.92-.598 2.5 2.5 0 0 1-.6-.92c-.109-.281-.24-.705-.275-1.485-.038-.843-.046-1.096-.046-3.233s.008-2.388.046-3.231c.036-.78.166-1.204.276-1.486.145-.373.319-.64.599-.92s.546-.453.92-.598c.282-.11.705-.24 1.485-.276.738-.034 1.024-.044 2.515-.045zm4.988 1.328a.96.96 0 1 0 0 1.92.96.96 0 0 0 0-1.92m-4.27 1.122a4.109 4.109 0 1 0 0 8.217 4.109 4.109 0 0 0 0-8.217m0 1.441a2.667 2.667 0 1 1 0 5.334 2.667 2.667 0 0 1 0-5.334',
    youtube:
      'M8.051 1.999h.089c.822.003 4.987.033 6.11.335a2.01 2.01 0 0 1 1.415 1.42c.101.38.172.883.22 1.402l.01.104.022.26.008.104c.065.914.073 1.77.074 1.957v.075c-.001.194-.01 1.108-.082 2.06l-.008.105-.009.104c-.05.572-.124 1.14-.235 1.558a2.01 2.01 0 0 1-1.415 1.42c-1.16.312-5.569.334-6.18.335h-.142c-.309 0-1.587-.006-2.927-.052l-.17-.006-.087-.004-.171-.007-.171-.007c-1.11-.049-2.167-.128-2.654-.26a2.01 2.01 0 0 1-1.415-1.419c-.111-.417-.185-.986-.235-1.558L.09 9.82l-.008-.104A31 31 0 0 1 0 7.68v-.123c.002-.215.01-.958.064-1.778l.007-.103.003-.052.008-.104.022-.26.01-.104c.048-.519.119-1.023.22-1.402a2.01 2.01 0 0 1 1.415-1.42c.487-.13 1.544-.21 2.654-.26l.17-.007.172-.006.086-.003.171-.007A100 100 0 0 1 7.858 2zM6.4 5.209v4.818l4.157-2.408z',
  };
  const socialLinks = () =>
    `<div class="social-links">${content.social.map((item) => `<a href="${escape(item.url)}" target="_blank" rel="noopener" aria-label="${escape(item.label)}" title="${escape(item.label)}"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${socialIcons[item.icon]}"/></svg>${item.badge ? `<span class="social-badge" aria-hidden="true">${escape(item.badge)}</span>` : ''}</a>`).join('')}</div>`;

  const mapLabels = { tran: [105, 85], peshtera: [370, 330], breznik: [135, 235], sofia: [485, 120] };
  let selectedCommunity = 'tran';
  let geographyLoad;
  async function renderReaderMap(slot) {
    if (typeof pinkGeography === 'undefined') {
      geographyLoad ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'bulgaria-geography.js';
        script.onload = resolve;
        script.onerror = () => {
          script.remove();
          geographyLoad = undefined;
          reject(new Error('Could not load the Pink community map.'));
        };
        document.head.append(script);
      });
      try {
        await geographyLoad;
      } catch (error) {
        slot.textContent = error.message;
        console.error(error);
        return;
      }
    }
    if (!slot.isConnected) return;
    slot.innerHTML = communityMap('about');
    bindCommunityMap(slot);
  }

  function projectCommunity([longitude, latitude]) {
    const scale = 420 / 1.65;
    return [360 + (longitude - 23.45) * Math.cos((42.325 * Math.PI) / 180) * scale, (43.15 - latitude) * scale];
  }
  function communityMap(key) {
    const polygons = pinkGeography.features
      .map((feature) => {
        const coordinates =
          feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
        const d = coordinates
          .flatMap((polygon) =>
            polygon.map(
              (ring) =>
                `M${ring
                  .map((point) =>
                    projectCommunity(point)
                      .map((value) => value.toFixed(2))
                      .join(','),
                  )
                  .join('L')}Z`,
            ),
          )
          .join('');
        return `<path class="map-country${feature.properties.code === 'BGR' ? ' map-bulgaria' : ''}" fill-rule="evenodd" d="${d}"/>`;
      })
      .join('');
    const markers = content.communities
      .map((place) => {
        const [x, y] = projectCommunity(place.coordinates);
        const [labelX, labelY] = mapLabels[place.id];
        return `<g data-map-dot="${place.id}"><path class="map-leader" d="M${x},${y}L${labelX},${labelY}"/><circle class="map-halo" cx="${x}" cy="${y}" r="12"/><circle class="map-dot" cx="${x}" cy="${y}" r="5"/></g>`;
      })
      .join('');
    return `<section class="community-map" data-community-map aria-label="Interactive map of Pink’s Bulgarian communities"><div class="community-map-inner"><div><div class="community-map-frame"><svg viewBox="0 0 720 420" aria-hidden="true" focusable="false">${polygons}<text class="map-country-name" x="555" y="58" text-anchor="middle">BULGARIA</text>${markers}</svg><div role="group" aria-label="Choose a Bulgarian community">${content.communities.map((place) => `<button class="map-label" data-map-place="${place.id}" style="left:${mapLabels[place.id][0] / 7.2}%;top:${mapLabels[place.id][1] / 4.2}%" aria-pressed="false" aria-controls="map-detail-${key}">${place.name}</button>`).join('')}</div></div><p class="map-credit">Town centers · ${external('https://www.naturalearthdata.com/', 'Natural Earth')}</p></div><div class="map-detail"><p class="eyebrow">PINK BULGARIA</p><div id="map-detail-${key}" aria-live="polite" aria-atomic="true"><h3 data-map-name></h3><p class="map-story-date" data-map-date></p><p class="map-detail-copy" data-map-copy></p><a class="text-link" data-map-reading></a><a class="map-open" data-map-open target="_blank" rel="noopener"></a></div><details class="content-info map-info"><summary aria-label="Info and sources for the community map">Info</summary><p>Approximate town centers, not program addresses. Select a town to explore its story or open a detailed map.</p><p>Coordinates: ${content.communities.map((place) => external(place.coordinateSource, place.name)).join(' · ')} (Wikipedia, coordinate fields).</p><p>Boundaries: ${external(pinkGeography.source, 'Natural Earth 1:50m, v5.1.2')} · ${external('https://www.naturalearthdata.com/about/terms-of-use/', 'Public domain')}. North is up; labels connect to the plotted town centers.</p></details></div></div></section>`;
  }
  function bindCommunityMap(root) {
    const buttons = [...root.querySelectorAll('[data-map-place]')];
    function select(id) {
      selectedCommunity = id;
      const place = content.communities.find((item) => item.id === id);
      const story = content.news.find((item) => item.id === place.reading);
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mapPlace === id)));
      root
        .querySelectorAll('[data-map-dot]')
        .forEach((dot) => dot.classList.toggle('is-selected', dot.dataset.mapDot === id));
      root.querySelector('[data-map-name]').textContent = place.name;
      root.querySelector('[data-map-date]').textContent = story ? date(story.date) : '';
      root.querySelector('[data-map-copy]').textContent = story
        ? story.intro
        : content.pages.about.sections.find((section) => section.id === 'bulgaria').paragraphs[0];
      const reading = root.querySelector('[data-map-reading]');
      reading.href = href(place.reading);
      reading.textContent = story ? 'Read the story ↗' : 'About Pink Bulgaria ↗';
      const open = root.querySelector('[data-map-open]');
      open.href = `https://www.openstreetmap.org/?mlat=${place.coordinates[1]}&mlon=${place.coordinates[0]}#map=12/${place.coordinates[1]}/${place.coordinates[0]}`;
      open.textContent = 'Open map ↗';
      open.setAttribute('aria-label', `Open ${place.name} in OpenStreetMap`);
    }
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => select(button.dataset.mapPlace));
      button.addEventListener('focus', () => select(button.dataset.mapPlace));
      button.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (index + step + buttons.length) % buttons.length;
        buttons[next].focus();
      });
    });
    select(selectedCommunity);
  }

  const groups = [
    {
      title: 'Get to know Pink',
      links: [
        ['about', 'Our story & locations'],
        ['news', 'News archive'],
        ['photos', 'Photos'],
        ['contact', 'Contact & get involved'],
      ],
    },
    {
      title: 'Explore the work',
      links: [
        ['work', 'The Pink Program'],
        ['clubs', 'Club catalog'],
        ['socialization', 'Socialization'],
        ['education', 'Education'],
        ['health-hygiene', 'Health & Hygiene'],
        ['life-skills', 'Life Skills'],
        ['community-service', 'Community Service'],
      ],
    },
    {
      title: 'Go a little deeper',
      links: [
        ['resources', 'Resources & newsletter'],
        ['press', 'Press Room'],
        ['press-releases', 'Press Releases'],
        ['brand-kit', 'Brand Kit'],
        ['media-resources', 'Media Resources'],
        ['media-contact-list', 'Media Contact List'],
      ],
    },
  ];
  document.querySelectorAll('[data-site-directory]').forEach((container) => {
    container.innerHTML = `<details class="site-directory"><summary aria-label="Explore all Pink sections" title="Explore all sections"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></summary><nav class="directory-panel" aria-label="All Pink sections">${groups.map((group) => `<div><h2>${group.title}</h2>${group.links.map(([id, title]) => pageLink(id, title, 'directory-link')).join('')}</div>`).join('')}</nav></details>`;
    const details = container.querySelector('details');
    details.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        details.open = false;
        details.querySelector('summary').focus();
      }
    });
    document.addEventListener('pointerdown', (event) => {
      if (!details.contains(event.target)) details.open = false;
    });
  });
  document.querySelectorAll('[data-foundation-footer]').forEach((footer) => {
    footer.innerHTML = `<div class="footer-top"><a class="brand-logo" href="./"><img src="pink-logo.png" width="250" height="250" alt="Pink Foundation home"></a><p>Every child deserves the chance to live a happy, healthy and successful life.</p>${pageLink('contact', 'Get in touch')}</div><div class="footer-links">${groups.map((group) => `<details class="footer-group"><summary><h2>${group.title}</h2></summary>${group.links.map(([id, title]) => pageLink(id, title, 'footer-link')).join('')}</details>`).join('')}</div>${socialLinks()}<div class="footer-bottom"><p data-footer-source>Original content: ${external(content.origin, 'Pink Foundation')} · Copyright 2021 PINK Foundation</p><details class="site-info"><summary>About this content preview</summary><p>Reworded from Pink’s published pages and news in their original narrative voices, reviewed 1 December 2026. Only marked quotations are verbatim. Historical announcements remain dated; unfinished source pages are identified. Original photos, documents and short quotations keep their references under Info or with the image. No open reuse license is asserted; confirm permissions before public deployment.</p><p>The original Privacy Policy link is a placeholder. This standalone preview does not submit newsletter, account or payment forms. External services have their own policies. Facebook posts were not accessible and have not been invented or imported.</p><p>Source coverage and editorial decisions are recorded in <code>content-coverage.json</code> in the editable source files. The earlier Pink Playground concept remains an illustrative IA study.</p></details></div>`;
  });

  function bindCollection(root, key, noun) {
    const cards = [...root.querySelectorAll('[data-collection-card]')];
    const search = root.querySelector('[data-collection-search]');
    const buttons = [...root.querySelectorAll('[data-collection-filter]')];
    const reset = root.querySelector('[data-collection-reset]');
    let active = states.get(key)?.filter || 'all';
    let topic = '';
    if (search) search.value = states.get(key)?.query || '';
    function update() {
      const query = search?.value.trim().toLocaleLowerCase() || '';
      let count = 0;
      cards.forEach((card) => {
        card.hidden = !(
          (active === 'all' || card.dataset.category === active) &&
          card.dataset.search.toLocaleLowerCase().includes(query) &&
          (!topic || card.dataset.topics?.split(' ').includes(topic))
        );
        if (!card.hidden) count += 1;
      });
      buttons.forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.collectionFilter === active)),
      );
      root.querySelector('[data-collection-count]').textContent =
        `${count} of ${cards.length} ${noun}${topic ? ` · ${document.querySelector('[data-program][aria-pressed="true"]')?.getAttribute('aria-label') || topic}` : ''}`;
      root.querySelector('[data-collection-empty]').hidden = count !== 0;
      reset.hidden = active === 'all' && !query && !topic;
      states.set(key, { ...states.get(key), filter: active, query: search?.value || '' });
    }
    buttons.forEach((button) =>
      button.addEventListener('click', () => {
        active = button.dataset.collectionFilter;
        update();
      }),
    );
    search?.addEventListener('input', update);
    reset.addEventListener('click', () => {
      active = 'all';
      topic = '';
      if (search) search.value = '';
      update();
      (search || buttons[0]).focus();
    });
    update();
    return {
      topic(value) {
        topic = value;
        active = 'all';
        if (search) search.value = '';
        update();
      },
    };
  }

  const photoDialog = document.querySelector('#photo-dialog');
  let photoTrigger;
  let photoOrder = [];
  let photoPosition = 0;
  function showPhoto() {
    const item = photo(photoOrder[photoPosition]);
    const target = document.querySelector('#gallery-photo');
    target.src = item.file;
    target.alt = item.alt;
    target.width = item.width;
    target.height = item.height;
    document.querySelector('#photo-title').textContent = item.caption;
    document.querySelector('#gallery-credit').innerHTML = item.source
      ? external(item.source, 'Photo / artwork: Pink Foundation')
      : escape(item.credit);
    document.querySelector('#gallery-position').textContent = `${photoPosition + 1} / ${photoOrder.length}`;
  }
  function bindPhotos(root) {
    root.querySelectorAll('[data-photo]').forEach((button) =>
      button.addEventListener('click', () => {
        photoTrigger = button;
        photoOrder = [...root.querySelectorAll('[data-photo]')]
          .filter((item) => !item.hidden)
          .map((item) => item.dataset.photo);
        photoPosition = photoOrder.indexOf(button.dataset.photo);
        showPhoto();
        photoDialog.showModal();
      }),
    );
  }
  if (photoDialog) {
    photoDialog.querySelector('.dialog-close').addEventListener('click', () => photoDialog.close());
    photoDialog.addEventListener('close', () => {
      if (photoTrigger?.isConnected) photoTrigger.focus({ preventScroll: true });
    });
    photoDialog.querySelectorAll('[data-photo-step]').forEach((button) =>
      button.addEventListener('click', () => {
        photoPosition = (photoPosition + Number(button.dataset.photoStep) + photoOrder.length) % photoOrder.length;
        showPhoto();
      }),
    );
    photoDialog.addEventListener('keydown', (event) => {
      const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (delta || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        photoPosition =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? photoOrder.length - 1
              : (photoPosition + delta + photoOrder.length) % photoOrder.length;
        showPhoto();
      }
    });
  }

  if (!reader) {
    const map = document.querySelector('[data-community-map-slot]');
    map.innerHTML = communityMap('home');
    bindCommunityMap(map);
    document.querySelector('#club-preview').innerHTML = content.clubs.slice(0, 4).map(clubCard).join('');
    const library = document.querySelector('#news-collection');
    library.innerHTML = `${toolbar('Search Pink’s news', [
      ['all', 'Everything'],
      ['story', 'Stories'],
      ['announcement', 'Announcements'],
    ])}<div class="library-grid">${content.news.map(newsCard).join('')}</div>${empty}`;
    const newsFilters = bindCollection(library, 'home-news', 'stories & announcements');
    const connection = document.querySelector('[data-related-news]');
    connection.addEventListener('click', () =>
      newsFilters.topic(document.querySelector('[data-program][aria-pressed="true"]').dataset.program),
    );
    const gallery = document.querySelector('#photo-preview');
    gallery.innerHTML = ['summer', 'nigeria', 'cooking', 'communityWork', 'suppliedCrafts', 'games']
      .map((id) => photoCard(photo(id)))
      .join('');
    bindPhotos(gallery);
    document.querySelector('#document-preview').innerHTML = documents();
    const images = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.src = target.dataset.visibleSrc;
        images.unobserve(target);
      }
    });
    document.querySelectorAll('img[data-visible-src]').forEach((image) => images.observe(image));
    return;
  }

  function renderSection(section, id) {
    return `<section class="reading-section" id="${id}/${section.id}"><h2>${escape(section.title)}</h2>${section.photo ? `<figure class="section-photo">${image(section.photo)}<figcaption>${external(photo(section.photo).source, 'Photo: Pink Foundation')}</figcaption></figure>` : ''}${section.quote ? `<blockquote>${escape(section.quote)}</blockquote>` : ''}${(section.paragraphs || []).map((text) => `<p>${escape(text)}</p>`).join('')}${section.note ? `<p class="content-notice">${escape(section.note)}</p>` : ''}${section.links ? `<div class="reading-links">${section.links.map((link) => (link.page ? pageLink(link.page, link.label) : external(link.url, link.label, 'text-link'))).join('')}</div>` : ''}${id === 'about' && section.id === 'bulgaria' ? '<div data-reader-map></div>' : ''}</section>`;
  }

  function renderReader() {
    if (readerId && states.has(readerId)) states.set(readerId, { ...states.get(readerId), scroll: window.scrollY });
    const [id = 'about', anchor] = (location.hash.slice(1) || 'about').split('/');
    const item = content.pages[id] || content.news.find((entry) => entry.id === id);
    const section = anchor && item?.sections.find((entry) => entry.id === anchor);
    photoDialog.close();
    document.querySelectorAll('.site-directory').forEach((menu) => {
      menu.open = false;
    });
    if (!item || (anchor && !section)) {
      document.title = 'Page not found — Pink Foundation';
      reader.innerHTML = `<section class="reader-heading"><p class="eyebrow">PAGE NOT FOUND</p><h1 tabindex="-1">This path hasn’t bloomed.</h1><p>The requested page or section is not available.</p>${pageLink('about', 'Explore Pink’s story')}</section>`;
      reader.querySelector('h1').focus({ preventScroll: true });
      readerId = '';
      return;
    }
    readerId = id;
    document.title = `${item.title} — Pink Foundation`;
    const isNews = Boolean(item.kind);
    const label = isNews ? (item.kind === 'story' ? 'Story' : 'Announcement') : item.label;
    const collection =
      item.type === 'clubs'
        ? `${toolbar('Club catalog', [['all', 'Everything'], ...[...new Set(content.clubs.map((club) => club.category))].map((category) => [category, category])], false)}<div class="club-grid">${content.clubs.map(clubCard).join('')}</div>${empty}`
        : item.type === 'news' || item.type === 'press'
          ? `${toolbar(
              'Search the archive',
              item.type === 'press'
                ? [['all', 'All announcements']]
                : [
                    ['all', 'Everything'],
                    ['story', 'Stories'],
                    ['announcement', 'Announcements'],
                  ],
            )}<div class="library-grid">${content.news
              .filter((entry) => item.type !== 'press' || entry.kind === 'announcement')
              .map(newsCard)
              .join('')}</div>${empty}`
          : item.type === 'photos'
            ? `${toolbar('Search the image collection', [['all', 'Everything'], ...[...new Set(content.photos.map((entry) => entry.category))].map((category) => [category, category])])}<div class="photo-grid">${content.photos.map(photoCard).join('')}</div>${empty}`
            : '';
    const related = item.related || [
      'news',
      ...item.topics.map(
        (topic) =>
          ({
            social: 'socialization',
            education: 'education',
            health: 'health-hygiene',
            life: 'life-skills',
            community: 'community-service',
          })[topic],
      ),
    ];
    reader.innerHTML = `<div class="reader-breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span>${isNews ? `<a href="${href('news')}">News</a><span aria-hidden="true">/</span>` : ''}<span>${escape(label)}</span></div><header class="reader-heading"><p class="eyebrow">${escape(label)}</p><h1 id="reader-title" tabindex="-1">${escape(item.title)}</h1>${isNews ? `<p class="article-byline"><time datetime="${item.date}">${escape(date(item.date))}</time> · ${item.author ? `By ${escape(item.author)}` : 'Published by Pink Foundation'}</p>` : ''}<p class="reader-intro">${escape(item.intro)}</p>${sourceLine(item)}${item.notice ? `<p class="content-notice">${escape(item.notice)}</p>` : ''}</header>${item.photo ? `<figure class="reader-cover">${image(item.photo, '', 'eager')}<figcaption>${external(photo(item.photo).source, 'Photo / artwork: Pink Foundation')}</figcaption></figure>` : ''}<div class="reader-layout${collection ? ' collection-layout' : ''}">${item.sections.length > 1 ? `<nav class="reading-toc" aria-label="On this page"><p class="eyebrow">ON THIS PAGE</p>${item.sections.map((entry) => `<a href="#${id}/${entry.id}">${escape(entry.title)}</a>`).join('')}</nav>` : ''}<div class="reading-body">${collection}${item.type === 'resources' ? `<section class="reading-section"><h2>Original publications</h2>${documents()}</section>` : ''}${item.type === 'brand' ? '<div class="brand-asset-preview"><img src="pink-logo.png" width="250" height="250" alt="Original Pink Foundation round logo"><span><b>#CC0066</b><br>Original primary pink</span></div>' : ''}${item.sections.map((entry) => renderSection(entry, id)).join('')}${item.type === 'contact' || item.type === 'resources' ? `<section class="reading-section"><h2>Find Pink on its official channels</h2>${socialLinks()}</section>` : ''}${item.extraPhotos ? `<div class="article-photo-grid">${item.extraPhotos.map((key) => `<figure>${image(key)}<figcaption>${external(photo(key).source, 'Photo / artwork: Pink Foundation')}</figcaption></figure>`).join('')}</div>` : ''}${item.document ? `<div class="reading-download">${external(content.documents.find((doc) => doc.id === item.document).url, 'Open the original release PDF', 'text-link')}</div>` : ''}${item.type === 'press' ? documents() : ''}</div></div><aside class="reader-related"><p class="eyebrow">KEEP EXPLORING</p><div>${[...new Set(related)].map((key) => pageLink(key, content.pages[key]?.label || content.news.find((entry) => entry.id === key)?.title)).join('')}</div></aside>`;
    const map = reader.querySelector('[data-reader-map]');
    if (map) renderReaderMap(map);
    if (collection)
      bindCollection(
        reader,
        id,
        item.type === 'clubs' ? 'clubs' : item.type === 'photos' ? 'images' : 'stories & announcements',
      );
    if (item.type === 'photos') bindPhotos(reader);
    document.querySelectorAll('.directory-link, .primary-links a').forEach((link) => {
      if (link.hash === `#${id}`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelector('#reader-title').focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (anchor) document.getElementById(`${id}/${anchor}`).scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: states.get(id)?.scroll || 0, behavior: 'instant' });
    });
  }
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    const main = document.querySelector('#reader-main');
    main.focus({ preventScroll: true });
    main.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  window.addEventListener('hashchange', renderReader);
  renderReader();
})();
