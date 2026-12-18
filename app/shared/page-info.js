(() => {
  const link = document.querySelector('[data-page-info]');
  const section = document.getElementById(link.hash.slice(1));
  const dialog = document.createElement('dialog');
  if (!dialog.showModal) return;

  dialog.className = 'page-info-dialog';
  dialog.id = `${section.id}-dialog`;
  dialog.setAttribute('aria-labelledby', section.getAttribute('aria-labelledby'));
  const actions = document.createElement('form');
  actions.method = 'dialog';
  const close = document.createElement('button');
  close.type = 'submit';
  close.textContent = 'Close';
  close.autofocus = true;
  actions.append(close);
  section.before(dialog);
  dialog.append(actions, section);

  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', dialog.id);
  button.append(...link.childNodes);
  link.replaceWith(button);

  let opener;
  function open(source) {
    if (dialog.open) return;
    opener = source;
    dialog.returnValue = '';
    dialog.showModal();
  }
  button.addEventListener('click', () => open(button));
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'navigate') (opener.isConnected ? opener : button).focus({ preventScroll: true });
  });
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const anchor = event.target.closest(`a[href="${link.hash}"]`);
    if (!anchor) return;
    event.preventDefault();
    open(anchor);
  });
  function openFragment() {
    if (location.hash === link.hash) open(button);
  }
  addEventListener('hashchange', openFragment);
  openFragment();
})();
