'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const normalize = require('../church-history/search-normalize.js');

function makeRelease(data) {
  const citations = new Map(data.citations.map((item) => [item.id, item]));
  const sources = new Map(data.sources.map((item) => [item.id, item]));
  function detail(record) {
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
    const evidence = [...ids].map((id) => {
      const citation = citations.get(id);
      if (!citation) throw new Error(`Unknown citation ${id} in ${record.id}`);
      if (!sources.has(citation.source_id)) throw new Error(`Unknown source ${citation.source_id} in ${record.id}`);
      return citation;
    });
    const sourceIDs = new Set(evidence.map((citation) => citation.source_id));
    return { record, citations: evidence, sources: [...sourceIDs].map((id) => sources.get(id)) };
  }
  const excluded = new Set(['church-of-jesus-christ-of-latter-day-saints', 'jehovahs-witnesses']);
  const nodes = data.nodes.filter((node) => !excluded.has(node.id));
  const visible = new Set(nodes.map((node) => node.id));
  const edges = data.edges.filter((edge) => visible.has(edge.from_id) && visible.has(edge.to_id));
  const entries = [...nodes].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const project = (record, fields) =>
    Object.fromEntries(fields.filter((field) => Object.hasOwn(record, field)).map((field) => [field, record[field]]));
  const content = {
    graph: {
      nodes: nodes.map((node) =>
        project(node, [
          'id',
          'name',
          'short_label',
          'kind',
          'start_year',
          'end_year',
          'region',
          'geographic_origin',
          'tradition_family',
          'current_status',
          'successor_ids',
          'summary',
        ]),
      ),
      edges: edges.map((edge) => project(edge, ['id', 'name', 'from_id', 'to_id', 'type', 'year'])),
    },
    nodes: Object.fromEntries(nodes.map((node) => [node.id, detail(node)])),
    edges: Object.fromEntries(edges.map((edge) => [edge.id, detail(edge)])),
    search: entries.map((node) => ({
      id: node.id,
      name: normalize(node.name),
      terms: [node.short_label, ...(node.aliases || []), node.id].map(normalize).filter(Boolean),
    })),
  };
  const release = crypto.createHash('sha256').update('content-v1\n').update(JSON.stringify(content)).digest('hex');
  return { release, ...content };
}

function writeRelease(data, output) {
  const release = makeRelease(data);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(release));
  return release;
}

module.exports = { makeRelease, writeRelease };
