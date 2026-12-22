(() => {
  'use strict';
  const form = document.querySelector('[data-reader-jump]');
  const input = form.elements[0];
  const valid = (number) => /^[1-9]\d*$/.test(number) && Number(number) <= Number(form.dataset.count);
  const size = Number(form.dataset.pageSize) || 1;
  const pageName = document.querySelector('.page-name');
  const bookTitle = pageName.textContent;
  const url = (number, hash = '') => {
    const start = Math.floor((number - 1) / size) * size + 1;
    return `${start === 1 ? './' : `${start}.html`}${hash || `#${form.dataset.anchor}${number}`}`;
  };
  function updateSectionHeading() {
    const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    if (location.hash && (!target || !document.getElementById('reading').contains(target))) return;
    let heading = target?.closest('.catechism-part');
    const article = target?.closest('article');
    if (!heading && article) {
      for (let sibling = article.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.matches('.catechism-part')) {
          heading = sibling;
          break;
        }
      }
    }
    heading ||= document.querySelector('#reading .catechism-part');
    if (!heading) return;
    pageName.textContent = heading.textContent;
    document.title = `${heading.textContent} · ${bookTitle} · Main Branch`;
  }
  addEventListener('hashchange', updateSectionHeading);
  updateSectionHeading();
  const values = new URLSearchParams(location.search).getAll(input.name);
  if (values.length) {
    if (values.length === 1 && valid(values[0])) {
      location.replace(url(values[0], location.hash));
      return;
    }
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    error.textContent = 'This reading does not exist.';
    form.before(error);
  }
  form.hidden = false;
  const jump = () => {
    if (valid(input.value)) location.assign(url(input.value));
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    jump();
  });
  if (input.tagName === 'SELECT') input.addEventListener('change', jump);

  // After a page change, announce the new range politely; focus stays at the top of the new page.
  const status = document.querySelector('[data-page-status]');
  if (!status) return;
  const key = 'reader-page-changed';
  document.addEventListener('click', (event) => {
    const link = event.target.closest('.question-pager a, .question-navigation a, .question-index a');
    if (!link || link.hash) return;
    try {
      sessionStorage.setItem(key, '1');
    } catch {}
  });
  let changed = false;
  try {
    changed = sessionStorage.getItem(key) === '1';
    sessionStorage.removeItem(key);
  } catch {}
  if (changed && !location.hash) setTimeout(() => (status.textContent = status.dataset.pageStatus), 150);
})();
