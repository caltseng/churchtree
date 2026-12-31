'use strict';

function collectCitationIds(record) {
  const ids = new Set();
  function collect(value, key = '') {
    if (Array.isArray(value)) {
      if (key === 'citations' || key === 'context_citations') {
        for (const id of value) ids.add(id);
      } else {
        for (const item of value) collect(item);
      }
    } else if (value && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) {
        if (key === 'profile_citations' && Array.isArray(item)) {
          for (const id of item) ids.add(id);
        } else collect(item, name);
      }
    }
  }
  collect(record);
  return ids;
}

module.exports = { collectCitationIds };
