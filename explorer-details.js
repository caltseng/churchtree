/* HTML builders for the Church History details panel. Every recorded value is escaped. */
window.ChurchDetailsHtml = function ({ sources: sourceList, citations: citationList, esc }) {
  const sources = new Map(sourceList.map((s) => [s.id, s])),
    citations = new Map(citationList.map((c) => [c.id, c]));
  function evidence(ids) {
    const unique = [...new Set(ids || [])];
    if (!unique.length) return '<p>No claim-linked citations recorded for this entry.</p>';
    return unique
      .map((id) => {
        const c = citations.get(id),
          s = sources.get(c?.source_id);
        if (!c || !s) return `<p>Evidence unavailable: ${esc(id)}</p>`;
        const url = safeLink(s.url);
        return `<div class="source">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}${c.note ? `<p>${esc(c.note)}</p>` : ''}<div>${esc(c.locator || '')}</div><small>${esc(s.kind || 'Source')} · accessed ${esc(c.accessed || 'not recorded')}</small></div>`;
      })
      .join('');
  }
  function list(title, items) {
    return items?.length ? `<h3>${title}</h3><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  }
  function safeLink(url) {
    try {
      const u = new URL(url);
      return ['http:', 'https:'].includes(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  }
  function people(items) {
    return items?.length
      ? '<h3>Key people</h3>' +
          items
            .map((person) => {
              if (typeof person === 'string') return '<p>' + esc(person) + '</p>';
              const url = safeLink(person.url);
              return (
                '<div class="source"><strong>' +
                (url
                  ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(person.name) + '</a>'
                  : esc(person.name)) +
                '</strong><p>' +
                esc(person.role || '') +
                '</p><p>' +
                esc(person.summary || '') +
                '</p>' +
                evidence(person.citations) +
                '</div>'
              );
            })
            .join('')
      : '';
  }
  function reading(items) {
    return items?.length
      ? '<h3>Read more</h3>' +
          items
            .map((x) => {
              const url = safeLink(x.url);
              return (
                '<div class="source">' +
                (url
                  ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(x.title) + '</a>'
                  : esc(x.title)) +
                '<p>' +
                esc(x.snippet || '') +
                '</p></div>'
              );
            })
            .join('')
      : '';
  }
  function documents(items) {
    return items?.length
      ? '<h3>Key documents and confessions</h3>' +
          items
            .map((x) => {
              const url = safeLink(x.url);
              return (
                '<div class="source"><strong>' +
                (url
                  ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(x.title) + '</a>'
                  : esc(x.title)) +
                '</strong> ' +
                esc(x.year || '') +
                '<p>' +
                esc(x.significance || '') +
                '</p>' +
                evidence(x.citations) +
                '</div>'
              );
            })
            .join('')
      : '';
  }
  function lifespan(node) {
    const start = node.start_year ?? 'Unknown origin';
    if (Number.isFinite(node.end_year)) return start + '–' + node.end_year;
    if (node.current_status === 'active') return start + '–present';
    return start + '–end unknown';
  }
  return { evidence, list, people, reading, documents, lifespan };
};
