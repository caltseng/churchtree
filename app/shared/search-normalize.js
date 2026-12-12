(function (root) {
  'use strict';
  function normalize(value) {
    return String(value ?? '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/\u0131/g, 'i')
      .replace(/['’‘]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = normalize;
  else root.normalizeChurchSearch = normalize;
})(globalThis);
