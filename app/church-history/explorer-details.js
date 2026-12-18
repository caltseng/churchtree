/* HTML builders for the Church History details panel. Every recorded value is escaped. */
window.ChurchDetailsHtml = function ({
  sources: sourceList,
  citations: citationList,
  esc,
  sourcePrefix = 'history-source',
}) {
  const sources = new Map(sourceList.map((s, i) => [s.id, { ...s, number: i + 1 }])),
    citations = new Map(citationList.map((c) => [c.id, c]));
  const targetId = (s) => `${sourcePrefix}-${s.number}`;
  function markers(ids) {
    const used = new Set((ids || []).map((id) => citations.get(id)?.source_id));
    const links = [...used]
      .filter((id) => sources.has(id))
      .map((id) => {
        const s = sources.get(id);
        return window.HTMLEscape.citationMarker(s.number, targetId(s), s.publisher || s.title);
      })
      .join('');
    return links ? '&nbsp;' + links : '';
  }
  function evidence() {
    if (!citationList.length) return '<p>No claim-linked citations recorded for this entry.</p>';
    return sourceList
      .map(({ id }) => {
        const s = sources.get(id);
        const url = safeLink(s.url);
        const refs = citationList.filter((c) => c.source_id === id);
        const details = refs
          .map(
            (c) =>
              `${c.note ? `<p>${esc(c.note)}</p>` : ''}<div>${esc(c.locator || '')}</div><small>${esc(s.kind || 'Source')} · accessed ${esc(c.accessed || 'not recorded')}</small>`,
          )
          .join('');
        return `<div class="source" id="${targetId(s)}" tabindex="-1"><strong>[${s.number}]</strong> ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)} · ${esc(s.publisher || 'Publisher not recorded')} · ${esc(s.published || 'Publication date not recorded')}${details}</div>`;
      })
      .join('');
  }
  function list(title, items, refs) {
    return items?.length
      ? `<h3>${title}</h3><ul>${items.map((x) => `<li>${esc(x)}${markers(refs)}</li>`).join('')}</ul>`
      : '';
  }
  function milestones(items, refs) {
    return items?.length
      ? `<h3>Milestones</h3><ul>${items.map((x) => `<li>${esc(x.year ?? '?')} &mdash; ${esc(x.label)}${markers(x.citations || refs)}</li>`).join('')}</ul>`
      : '';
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
                markers(person.citations) +
                '</p>' +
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
                markers(x.citations) +
                '</p>' +
                '</div>'
              );
            })
            .join('')
      : '';
  }
  function lifespan(node) {
    const start = node.start_year;
    if (!Number.isInteger(start)) return 'Unknown origin';
    const end = Number.isInteger(node.end_year)
      ? node.end_year
      : !node.aggregate && node.current_status === 'active'
        ? 'now'
        : '?';
    return start === end ? String(start) : `${start}–${end}`;
  }
  return { evidence, markers, list, milestones, people, reading, documents, lifespan };
};
