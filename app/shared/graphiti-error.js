window.showGraphitiError = function (container, message, error, onRetry = () => location.reload()) {
  console.error(message, error);
  const note = document.createElement('p');
  note.setAttribute('role', 'alert');
  note.textContent = message;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry';
  retry.onclick = onRetry;
  container.replaceChildren(note, retry);
};
