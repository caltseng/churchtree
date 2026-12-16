(() => {
  'use strict';
  const form = document.querySelector('[data-reader-jump]');
  const input = form.elements[0];
  const valid = (number) => /^[1-9]\d*$/.test(number) && Number(number) <= Number(form.dataset.count);
  const size = Number(form.dataset.pageSize) || 1;
  const url = (number, hash = '') => {
    const start = Math.floor((number - 1) / size) * size + 1;
    return `${start === 1 ? './' : `${start}.html`}${hash || `#${form.dataset.anchor}${number}`}`;
  };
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
})();
