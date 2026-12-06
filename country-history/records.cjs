// Shared editorial record factories for each *-history/data.cjs. Never a public asset.
function sources(rows) {
  return rows.map(([id, title, publisher, published, url, perspective]) => ({
    id,
    title,
    publisher,
    published,
    url,
    perspective,
  }));
}

// `accessed` is a date string or a function of the mapped citation.
function citations(rows, accessed, fields = ['id', 'source_id', 'research', 'locator']) {
  return rows.map((row) => {
    const citation = Object.fromEntries(fields.map((field, index) => [field, row[index]]));
    citation.accessed = typeof accessed === 'function' ? accessed(citation) : accessed;
    return citation;
  });
}

function eventFactory({ basis, testimony = '' }) {
  return (id, research, lane_id, start, title, summary, caveat, evidence, options = {}) => ({
    id,
    research,
    lane_id,
    title,
    summary,
    caveat,
    date: { start, end: start, kind: 'point', basis: options.basis || basis, ...options.date },
    testimony: options.testimony || testimony,
    claim_citations: { date: evidence, summary: evidence },
    review: options.review || 'qualified',
    aliases: options.aliases || [],
  });
}

module.exports = { sources, citations, eventFactory };
