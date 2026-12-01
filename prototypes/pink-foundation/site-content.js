'use strict';

(() => {
  const content = foundationContent;
  const reader = document.querySelector('#reader-view');
  const states = new Map();
  let readerId = '';
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const href = id => `explore.html#${id}`;
  const external = (url, label, className = '') => `<a class="${className}" href="${escape(url)}" target="_blank" rel="noopener">${escape(label)} <span aria-hidden="true">↗</span></a>`;
  const pageLink = (id, label, className = 'text-link') => `<a class="${className}" href="${href(id)}">${escape(label)} <span aria-hidden="true">↗</span></a>`;
  const photo = id => {
    const result = content.photos.find(item => item.id === id);
    if (!result) throw new Error(`Unknown Pink photo: ${id}`);
    return result;
  };
  const image = (id, className = '', loading = 'lazy') => {
    const item = photo(id);
    return `<img class="${className}" src="${item.file}" alt="${escape(item.alt)}" width="${item.width}" height="${item.height}" loading="${loading}">`;
  };
  const date = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
  const sourceLine = item => `<details class="content-info source-info"><summary aria-label="Info and references for this page">Info</summary>${(item.info || []).map(text => `<p>${escape(text)}</p>`).join('')}<p>${external(item.source, 'Original page')}${(item.additionalSources || []).map(url => ` · ${external(url, 'Related page')}`).join('')}</p></details>`;
  const newsCard = item => `<a class="library-card news-card" href="${href(item.id)}" data-collection-card data-category="${item.kind}" data-topics="${item.topics.join(' ')}" data-search="${escape(`${item.title} ${item.intro} ${item.author || ''}`)}">${image(item.photo, 'library-source-photo')}<span class="eyebrow">${item.kind === 'story' ? 'STORY' : 'ANNOUNCEMENT'} / <time datetime="${item.date}">${escape(date(item.date))}</time></span><strong>${escape(item.title)}</strong><p>${escape(item.intro)}</p><span class="library-card-footer">Read the story <b aria-hidden="true">↗</b></span></a>`;
  const clubCard = item => `<article class="club-card" data-collection-card data-category="${escape(item.category)}" data-search="${escape(`${item.name} ${item.copy}`)}">${item.photo ? image(item.photo, 'club-photo') : `<span class="club-mark" aria-hidden="true">${escape(item.name.charAt(0))}</span>`}<p class="eyebrow">${escape(item.category)}</p><h3>${escape(item.name)}</h3><p>${escape(item.copy)}</p>${pageLink(item.related, 'Explore the connection')}</article>`;
  const photoCard = item => `<button class="photo-card" data-photo="${escape(item.id)}" data-collection-card data-category="${escape(item.category)}" data-search="${escape(`${item.caption} ${item.alt}`)}" aria-label="View photo: ${escape(item.caption)}">${image(item.id)}<span>${escape(item.caption)} <b aria-hidden="true">↗</b></span></button>`;
  const toolbar = (label, filters, searchable = true) => `<div class="collection-toolbar">${searchable ? `<label class="collection-search">${escape(label)}<input type="search" data-collection-search placeholder="Type to explore…" autocomplete="off"></label>` : ''}<div class="collection-filters" role="group" aria-label="${escape(label)} categories">${filters.map(([key, title]) => `<button data-collection-filter="${escape(key)}" aria-pressed="${key === 'all'}">${escape(title)}</button>`).join('')}</div><p data-collection-count role="status"></p><button class="clear-collection" data-collection-reset hidden>Clear filters ×</button></div>`;
  const empty = '<p class="collection-empty" data-collection-empty hidden>No matches. Try another word or clear the filters.</p>';
  const documents = () => `<div class="document-grid">${content.documents.map(item => `<article class="document-card"><span class="eyebrow">${escape(item.format)}</span><h3>${escape(item.title)}</h3><p>${escape(item.description)}</p>${external(item.url, 'Open original PDF', 'text-link')}${item.note ? `<details><summary>Accessibility information</summary><p>${escape(item.note)}</p></details>` : ''}</article>`).join('')}</div>`;
  const socialLinks = () => `<div class="social-links">${content.social.map(item => external(item.url, item.label)).join('')}</div>`;

  const groups = [
    { title: 'Get to know Pink', links: [['about', 'Our story & locations'], ['news', 'News archive'], ['photos', 'Photos'], ['contact', 'Contact & get involved']] },
    { title: 'Explore the work', links: [['work', 'The Pink Program'], ['clubs', 'Club catalog'], ['socialization', 'Socialization'], ['education', 'Education'], ['health-hygiene', 'Health & Hygiene'], ['life-skills', 'Life Skills'], ['community-service', 'Community Service']] },
    { title: 'Go a little deeper', links: [['resources', 'Resources & newsletter'], ['press', 'Press Room'], ['press-releases', 'Press Releases'], ['brand-kit', 'Brand Kit'], ['media-resources', 'Media Resources'], ['media-contact-list', 'Media Contact List']] }
  ];
  document.querySelectorAll('[data-site-directory]').forEach(container => {
    container.innerHTML = `<details class="site-directory"><summary aria-label="Explore all Pink sections" title="Explore all sections"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></summary><nav class="directory-panel" aria-label="All Pink sections">${groups.map(group => `<div><h2>${group.title}</h2>${group.links.map(([id, title]) => pageLink(id, title, 'directory-link')).join('')}</div>`).join('')}</nav></details>`;
    const details = container.querySelector('details');
    details.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        details.open = false;
        details.querySelector('summary').focus();
      }
    });
    document.addEventListener('pointerdown', event => {
      if (!details.contains(event.target)) details.open = false;
    });
  });
  document.querySelectorAll('[data-foundation-footer]').forEach(footer => {
    footer.innerHTML = `<div class="footer-top"><a class="brand-logo" href="futures.html"><img src="pink-logo.png" width="250" height="250" alt="Pink Foundation home"></a><p>Every child deserves the chance to live a<br>happy, healthy and successful life.</p>${pageLink('contact', 'Get in touch')}</div><div class="footer-links">${groups.map(group => `<details class="footer-group"><summary><h2>${group.title}</h2></summary>${group.links.map(([id, title]) => pageLink(id, title, 'footer-link')).join('')}</details>`).join('')}</div>${socialLinks()}<div class="footer-bottom"><p data-footer-source>Original content: ${external(content.origin, 'Pink Foundation')} · Copyright 2021 PINK Foundation</p><details class="site-info"><summary>About this content preview</summary><p>Adapted from Pink’s published pages and news, reviewed 1 December 2026. Historical announcements remain dated; unfinished source pages are identified. Original photos, documents and short quotations keep their references under Info or with the image. No open reuse license is asserted; confirm permissions before public deployment.</p><p>The original Privacy Policy link is a placeholder. This standalone preview does not submit newsletter, account or payment forms. External services have their own policies. Facebook posts were not accessible and have not been invented or imported.</p><p>Source coverage and editorial decisions are recorded in <code>content-coverage.json</code> in the editable source files. The earlier Pink Playground concept remains an illustrative IA study.</p></details></div>`;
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
      cards.forEach(card => {
        card.hidden = !((active === 'all' || card.dataset.category === active) && card.dataset.search.toLocaleLowerCase().includes(query) && (!topic || card.dataset.topics?.split(' ').includes(topic)));
        if (!card.hidden) count += 1;
      });
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.collectionFilter === active)));
      root.querySelector('[data-collection-count]').textContent = `${count} of ${cards.length} ${noun}${topic ? ` · ${document.querySelector('[data-program][aria-pressed="true"]')?.getAttribute('aria-label') || topic}` : ''}`;
      root.querySelector('[data-collection-empty]').hidden = count !== 0;
      reset.hidden = active === 'all' && !query && !topic;
      states.set(key, { ...states.get(key), filter: active, query: search?.value || '' });
    }
    buttons.forEach(button => button.addEventListener('click', () => { active = button.dataset.collectionFilter; update(); }));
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
      }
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
    document.querySelector('#gallery-credit').innerHTML = item.source ? external(item.source, 'Photo / artwork: Pink Foundation') : escape(item.credit);
    document.querySelector('#gallery-position').textContent = `${photoPosition + 1} / ${photoOrder.length}`;
  }
  function bindPhotos(root) {
    root.querySelectorAll('[data-photo]').forEach(button => button.addEventListener('click', () => {
      photoTrigger = button;
      photoOrder = [...root.querySelectorAll('[data-photo]')].filter(item => !item.hidden).map(item => item.dataset.photo);
      photoPosition = photoOrder.indexOf(button.dataset.photo);
      showPhoto();
      photoDialog.showModal();
    }));
  }
  if (photoDialog) {
    photoDialog.querySelector('.dialog-close').addEventListener('click', () => photoDialog.close());
    photoDialog.addEventListener('close', () => { if (photoTrigger?.isConnected) photoTrigger.focus({ preventScroll: true }); });
    photoDialog.querySelectorAll('[data-photo-step]').forEach(button => button.addEventListener('click', () => {
      photoPosition = (photoPosition + Number(button.dataset.photoStep) + photoOrder.length) % photoOrder.length;
      showPhoto();
    }));
    photoDialog.addEventListener('keydown', event => {
      const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (delta || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        photoPosition = event.key === 'Home' ? 0 : event.key === 'End' ? photoOrder.length - 1 : (photoPosition + delta + photoOrder.length) % photoOrder.length;
        showPhoto();
      }
    });
  }

  if (!reader) {
    document.querySelector('#club-preview').innerHTML = content.clubs.slice(0, 4).map(clubCard).join('');
    const library = document.querySelector('#news-collection');
    library.innerHTML = `${toolbar('Search Pink’s news', [['all', 'Everything'], ['story', 'Stories'], ['announcement', 'Announcements']])}<div class="library-grid">${content.news.map(newsCard).join('')}</div>${empty}`;
    const newsFilters = bindCollection(library, 'home-news', 'stories & announcements');
    const connection = document.querySelector('[data-related-news]');
    connection.addEventListener('click', () => newsFilters.topic(document.querySelector('[data-program][aria-pressed="true"]').dataset.program));
    const gallery = document.querySelector('#photo-preview');
    gallery.innerHTML = ['summer', 'nigeria', 'cooking', 'communityWork', 'suppliedCrafts', 'games'].map(id => photoCard(photo(id))).join('');
    bindPhotos(gallery);
    document.querySelector('#document-preview').innerHTML = documents();
    return;
  }

  function renderSection(section, id) {
    return `<section class="reading-section" id="${id}/${section.id}"><h2>${escape(section.title)}</h2>${section.photo ? `<figure class="section-photo">${image(section.photo)}<figcaption>${external(photo(section.photo).source, 'Photo: Pink Foundation')}</figcaption></figure>` : ''}${section.quote ? `<blockquote>${escape(section.quote)}</blockquote>` : ''}${(section.paragraphs || []).map(text => `<p>${escape(text)}</p>`).join('')}${section.note ? `<p class="content-notice">${escape(section.note)}</p>` : ''}${section.links ? `<div class="reading-links">${section.links.map(link => link.page ? pageLink(link.page, link.label) : external(link.url, link.label, 'text-link')).join('')}</div>` : ''}</section>`;
  }

  function renderReader() {
    if (readerId && states.has(readerId)) states.set(readerId, { ...states.get(readerId), scroll: window.scrollY });
    const [id = 'about', anchor] = (location.hash.slice(1) || 'about').split('/');
    const item = content.pages[id] || content.news.find(entry => entry.id === id);
    const section = anchor && item?.sections.find(entry => entry.id === anchor);
    photoDialog.close();
    document.querySelectorAll('.site-directory').forEach(menu => { menu.open = false; });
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
    const label = isNews ? item.kind === 'story' ? 'Story' : 'Announcement' : item.label;
    const collection = item.type === 'clubs' ? `${toolbar('Club catalog', [['all', 'Everything'], ...[...new Set(content.clubs.map(club => club.category))].map(category => [category, category])], false)}<div class="club-grid">${content.clubs.map(clubCard).join('')}</div>${empty}` :
      item.type === 'news' || item.type === 'press' ? `${toolbar('Search the archive', item.type === 'press' ? [['all', 'All announcements']] : [['all', 'Everything'], ['story', 'Stories'], ['announcement', 'Announcements']])}<div class="library-grid">${content.news.filter(entry => item.type !== 'press' || entry.kind === 'announcement').map(newsCard).join('')}</div>${empty}` :
      item.type === 'photos' ? `${toolbar('Search the image collection', [['all', 'Everything'], ...[...new Set(content.photos.map(entry => entry.category))].map(category => [category, category])])}<div class="photo-grid">${content.photos.map(photoCard).join('')}</div>${empty}` : '';
    const related = item.related || ['news', ...item.topics.map(topic => ({ social: 'socialization', education: 'education', health: 'health-hygiene', life: 'life-skills', community: 'community-service' })[topic])];
    reader.innerHTML = `<div class="reader-breadcrumb"><a href="futures.html">Home</a><span aria-hidden="true">/</span>${isNews ? `<a href="${href('news')}">News</a><span aria-hidden="true">/</span>` : ''}<span>${escape(label)}</span></div><header class="reader-heading"><p class="eyebrow">${escape(label)}</p><h1 id="reader-title" tabindex="-1">${escape(item.title)}</h1>${isNews ? `<p class="article-byline"><time datetime="${item.date}">${escape(date(item.date))}</time> · ${item.author ? `By ${escape(item.author)}` : 'Published by Pink Foundation'}</p>` : ''}<p class="reader-intro">${escape(item.intro)}</p>${sourceLine(item)}${item.notice ? `<p class="content-notice">${escape(item.notice)}</p>` : ''}</header>${item.photo ? `<figure class="reader-cover">${image(item.photo, '', 'eager')}<figcaption>${external(photo(item.photo).source, 'Photo / artwork: Pink Foundation')}</figcaption></figure>` : ''}<div class="reader-layout${collection ? ' collection-layout' : ''}">${item.sections.length > 1 ? `<nav class="reading-toc" aria-label="On this page"><p class="eyebrow">ON THIS PAGE</p>${item.sections.map(entry => `<a href="#${id}/${entry.id}">${escape(entry.title)}</a>`).join('')}</nav>` : ''}<div class="reading-body">${collection}${item.type === 'resources' ? `<section class="reading-section"><h2>Original publications</h2>${documents()}</section>` : ''}${item.type === 'brand' ? '<div class="brand-asset-preview"><img src="pink-logo.png" width="250" height="250" alt="Original Pink Foundation round logo"><span><b>#CC0066</b><br>Original primary pink</span></div>' : ''}${item.sections.map(entry => renderSection(entry, id)).join('')}${item.type === 'contact' || item.type === 'resources' ? `<section class="reading-section"><h2>Find Pink on its official channels</h2>${socialLinks()}</section>` : ''}${item.extraPhotos ? `<div class="article-photo-grid">${item.extraPhotos.map(key => `<figure>${image(key)}<figcaption>${external(photo(key).source, 'Photo / artwork: Pink Foundation')}</figcaption></figure>`).join('')}</div>` : ''}${item.document ? `<div class="reading-download">${external(content.documents.find(doc => doc.id === item.document).url, 'Open the original release PDF', 'text-link')}</div>` : ''}${item.type === 'press' ? documents() : ''}</div></div><aside class="reader-related"><p class="eyebrow">KEEP EXPLORING</p><div>${[...new Set(related)].map(key => pageLink(key, content.pages[key]?.label || content.news.find(entry => entry.id === key)?.title)).join('')}</div></aside>`;
    if (collection) bindCollection(reader, id, item.type === 'clubs' ? 'clubs' : item.type === 'photos' ? 'images' : 'stories & announcements');
    if (item.type === 'photos') bindPhotos(reader);
    document.querySelectorAll('.directory-link, .primary-links a').forEach(link => {
      if (link.hash === `#${id}`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelector('#reader-title').focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (anchor) document.getElementById(`${id}/${anchor}`).scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: states.get(id)?.scroll || 0, behavior: 'instant' });
    });
  }
  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    const main = document.querySelector('#reader-main');
    main.focus({ preventScroll: true });
    main.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  window.addEventListener('hashchange', renderReader);
  renderReader();
})();
