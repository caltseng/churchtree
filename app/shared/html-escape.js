(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HTMLEscape = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHTML(characters, emptyNullish, value) {
    return String(emptyNullish ? (value ?? '') : value).replace(characters, (character) => entities[character]);
  }
  const esc = escapeHTML.bind(null, /[&<>"']/g, false);
  return {
    esc,
    citationMarker(number, id, name, className = '') {
      return `<a class="citation-marker${className ? ' ' + esc(className) : ''}" href="#${esc(id)}" aria-label="Source ${number}: ${esc(name)}">[${number}]</a>`;
    },
    // Keep the historical reader's serialized HTML unchanged.
    escReader: escapeHTML.bind(null, /[&<"]/g, false),
    escNullable: escapeHTML.bind(null, /[&<>"']/g, true),
  };
});
