/* Compact lineage: ordered cards, branch lanes and side-channel routing; spacing is not elapsed time. */
(() => {
  'use strict';
  const majorRows = {
    Catholic: 0,
    Orthodox: 0,
    Reformed: 1,
    Anglican: 1,
    Lutheran: 1,
    Presbyterian: 2,
    Baptist: 2,
    Methodist: 2,
    Revivalist: 3,
    Holiness: 3,
    Restorationist: 3,
    Adventist: 4,
    Pentecostal: 4,
  };

  function aggregateEntries(entries, nodes, groups) {
    const ids = new Set(entries.map((n) => n.id)),
      claimed = new Set(),
      out = [];
    for (const g of groups) {
      const members = g.members.filter((id) => ids.has(id));
      if (!members.length) continue;
      members.forEach((id) => claimed.add(id));
      out.push({
        id: g.id,
        name: g.name,
        short_label: g.name,
        tradition_family: nodes.get(members[0]).tradition_family || 'Other',
        members,
        start_year: Math.min(...members.map((id) => nodes.get(id).start_year)),
        aggregate: true,
      });
    }
    entries.filter((n) => !claimed.has(n.id)).forEach((n) => out.push(n));
    return out;
  }

  function majorBranches(data, families) {
    return {
      entries: families.map((f) => ({
        id: 'family:' + f,
        name: f,
        short_label: f,
        members: data.nodes.filter((n) => (n.tradition_family || 'Other') === f).map((n) => n.id),
        family: f,
        aggregate: true,
      })),
      edges: data.edges,
    };
  }

  function branchScope(data, scoped, level, ancestors, groups) {
    const nodes = new Map(data.nodes.map((n) => [n.id, n]));
    let entries = level === 1 ? aggregateEntries(scoped, nodes, groups) : scoped.map((n) => ({ ...n }));
    const scopeIds = new Set(scoped.map((n) => n.id)),
      ancestryIds = new Set();
    scoped.forEach((n) => ancestors(n.id).forEach((id) => ancestryIds.add(id)));
    // Keep originating bodies outside the active chronology, without pretending a
    // collapsed ancestry path is a direct split. Roots are relative to this dataset.
    const roots = data.nodes.filter(
      (n) => ancestryIds.has(n.id) && !scopeIds.has(n.id) && !data.edges.some((e) => e.to_id === n.id),
    );
    entries.unshift(...roots.map((n) => ({ ...n, context: true })));
    entries = entries.map((n) => (n.id === 'catholic-church' ? { ...n, context: true } : n));
    const edges = data.edges.filter((e) => scopeIds.has(e.from_id) && scopeIds.has(e.to_id));
    for (const root of roots) {
      const queue = [{ id: root.id, path: [] }],
        seen = new Set([root.id]);
      while (queue.length) {
        const current = queue.shift();
        for (const e of data.edges.filter((e) => e.from_id === current.id)) {
          if (scopeIds.has(e.to_id)) {
            edges.push({
              ...e,
              id: 'context:' + root.id + ':' + e.to_id,
              from_id: root.id,
              context: true,
              path: [...current.path, e.id],
              description: `Collapsed ancestry path through ${current.path.length} intermediate recorded relationships. This is lineage context, not a direct split.`,
              name: 'Origin context · collapsed lineage',
            });
          } else if (!seen.has(e.to_id)) {
            seen.add(e.to_id);
            queue.push({ id: e.to_id, path: [...current.path, e.id] });
          }
        }
      }
    }
    return { entries, edges };
  }

  /* Level 0 summarizes families; deeper levels add dashed origin context for collapsed ancestry. */
  window.compactLineageScope = function ({ data, level, families, scoped, ancestors, groups }) {
    return level === 0 ? majorBranches(data, families) : branchScope(data, scoped, level, ancestors, groups);
  };

  function collapseEdges(entries, rawEdges) {
    const membership = new Map();
    entries.forEach((n) => (n.members || [n.id]).forEach((id) => membership.set(id, n.id)));
    const edgeMap = new Map();
    for (const e of rawEdges) {
      const a = membership.get(e.from_id),
        b = membership.get(e.to_id);
      if (!a || !b || a === b) continue;
      const key = a + '|' + b;
      let edge = edgeMap.get(key);
      if (!edge) {
        edge = { id: key, from_id: a, to_id: b, originals: [], type: e.type, context: e.context };
        edgeMap.set(key, edge);
      }
      edge.originals.push(e);
    }
    return [...edgeMap.values()];
  }

  function drawEdges(scene, svg, edges, entries, routes, onConnection) {
    scene
      .append('g')
      .selectAll('path')
      .data(edges)
      .join('path')
      .attr('class', (e) => `link ${new Set(e.originals.map((x) => x.type)).size > 1 ? 'mixed' : e.type}`)
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr(
        'aria-label',
        (e) =>
          `${entries.find((n) => n.id === e.from_id).name} to ${entries.find((n) => n.id === e.to_id).name}, ${e.originals.length} relationships${e.context ? ', collapsed origin context, not a direct split' : ''}`,
      )
      .attr('marker-end', 'url(#arrow)')
      .attr('stroke-dasharray', (e) => (e.context ? '5 4' : null))
      .attr('d', (e) => routes.get(e.id))
      .on('mouseenter', function (_, e) {
        svg.selectAll('.link').style('opacity', (other) => (other === e ? 1 : 0.12));
        d3.select(this).raise();
      })
      .on('mouseleave', () => svg.selectAll('.link').style('opacity', null))
      .on('click', (_, e) => onConnection(e))
      .on('keydown', (ev, e) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onConnection(e);
        }
      })
      .append('title')
      .text((e) => e.originals.map((x) => x.name || x.type).join('; '));
  }

  function drawCards(scene, entries, positions, { selected, isActive, label, onNode }) {
    const groups = scene
      .append('g')
      .selectAll('g')
      .data(entries)
      .join('g')
      .attr(
        'class',
        (n) =>
          `node ${n.aggregate ? 'aggregate' : ''} ${n.context ? 'context' : ''}${isActive(n) ? ' active' : ''}${n.id === selected ? ' selected' : ''}`,
      )
      .attr('data-id', (n) => n.id)
      .attr('transform', (n) => {
        const p = positions.get(n.id);
        return `translate(${p.x},${p.y})`;
      })
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', (n) => n.name + (isActive(n) ? ', active today' : ''))
      .on('click', (_, n) => onNode(n))
      .on('keydown', function (ev, n) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          this.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      });
    groups.append('rect').attr('width', 205).attr('height', 54).attr('rx', 8);
    groups
      .append('text')
      .attr('x', 10)
      .attr('y', 18)
      .each(function (n) {
        const text = d3.select(this),
          words = label(n).split(' ');
        let line = '',
          lines = [];
        for (const word of words) {
          if ((line + ' ' + word).length > 29) {
            lines.push(line);
            line = word;
          } else line += (line ? ' ' : '') + word;
        }
        if (line) lines.push(line);
        lines.slice(0, 2).forEach((l, i) =>
          text
            .append('tspan')
            .attr('x', 10)
            .attr('dy', i ? 13 : 0)
            .text(l),
        );
      });
    groups
      .append('text')
      .attr('class', 'date')
      .attr('x', 10)
      .attr('y', 46)
      .text((n) =>
        n.context
          ? 'Origin context · outside time scale'
          : n.aggregate
            ? `${n.members.length} entries · click to explore`
            : `${n.start_year ?? 'Date unknown'} · ${n.region || n.kind || ''}`,
      );
    groups.append('title').text((n) => n.name);
  }

  /* Returns the graph gesture control, or null when nothing is in scope. */
  function renderLineage({
    container,
    entries,
    edges: rawEdges,
    overview = false,
    selected = null,
    scale = 1,
    presentation = {},
    onNode,
    onConnection,
    onLayout,
    graphitiLayout,
  }) {
    if (!entries.length) {
      container.innerHTML = '<p class="empty">No entries in this period. Widen the date range.</p>';
      return null;
    }
    const isActive = presentation.isActive || (() => false);
    const label = presentation.label || ((n) => n.short_label || n.name);
    const edges = collapseEdges(entries, rawEdges);
    onLayout?.({ edges });
    const width = Math.max(650, container.clientWidth - 20);
    const familyOf = (n) => n.family || n.tradition_family || 'Other';
    const laneOf = (n) => (overview ? String(majorRows[familyOf(n)] ?? 5) : familyOf(n));
    const laneIds = [...new Set(entries.map(laneOf))].sort((a, b) =>
      overview ? Number(a) - Number(b) : (majorRows[a] ?? 5) - (majorRows[b] ?? 5) || a.localeCompare(b),
    );
    const years = (list) => list.map((n) => n.start_year).filter(Number.isFinite);
    const datedYears = years(entries.filter((n) => !n.context));
    const firstYear = Math.min(...(datedYears.length ? datedYears : years(entries)), 1e4);
    const result = graphitiLayout(
      {
        nodes: entries.map((n) => ({
          id: n.id,
          kind: n.aggregate ? 'aggregate' : 'body',
          label: label(n),
          laneId: laneOf(n),
          ordinal: overview
            ? (majorRows[familyOf(n)] ?? 5)
            : n.context
              ? firstYear - 1
              : Number.isFinite(n.start_year)
                ? n.start_year
                : firstYear,
          ...(n.aggregate ? { aggregate: { memberIds: n.members } } : {}),
        })),
        edges: edges.map((e) => ({
          id: e.id,
          kind: e.type,
          source: e.from_id,
          target: e.to_id,
          label: e.originals.map((original) => original.name || original.type).join('; '),
          ...(e.context
            ? {
                role: 'collapsed-ancestry',
                hiddenHops: Math.max(...e.originals.map((original) => original.path?.length || 1)),
              }
            : { role: 'split' }),
        })),
        lanes: laneIds.map((id) => ({
          id,
          label: overview
            ? entries
                .filter((n) => laneOf(n) === id)
                .map(familyOf)
                .join(' / ')
            : id,
        })),
      },
      { cardWidth: 205, cardHeight: 54, columnGap: 40, laneGap: 32 },
    );
    if (!result.ok) {
      throw new Error(`Graphiti rejected the lineage: ${JSON.stringify(result.diagnostics)}`);
    }
    const lineage = result.value;
    const positions = new Map(lineage.nodes.map((card) => [card.node.id, { x: card.x, y: card.y }]));
    const routes = new Map(lineage.edges.map((route) => [route.edge.id, route.path]));
    const actualWidth = Math.max(width, lineage.bounds.width);
    const height = Math.max(lineage.bounds.height, container.clientHeight - 20);
    const svg = d3
      .select(container)
      .append('svg')
      .attr('width', actualWidth)
      .attr('height', height)
      .attr('data-renderer', 'graphiti-lineage')
      .attr('aria-label', overview ? 'Connected major traditions' : 'Historical lineage graph');
    svg
      .append('defs')
      .append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -4 8 8')
      .attr('refX', 7)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-3L7,0L0,3Z')
      .attr('fill', 'var(--ct-arrow)');
    const scene = svg.append('g').attr('class', 'graph-scene');
    scene
      .append('g')
      .attr('aria-hidden', 'true')
      .selectAll('text')
      .data(lineage.lanes)
      .join('text')
      .attr('class', 'lineage-lane')
      .attr('x', 24)
      .attr('y', (lane) => lane.y + 19)
      .text((lane) => lane.label);
    const control = window.ChurchTimelineModel.graphGestures(container, svg, scene, actualWidth, height, scale);
    drawEdges(scene, svg, edges, entries, routes, onConnection);
    drawCards(scene, entries, positions, { selected, isActive, label, onNode });
    return control;
  }

  let loading;
  let loadedLayout;
  function loadD3() {
    if (window.d3) return;
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://d3js.org/d3.v7.min.js';
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('D3 did not load for Compact lineage.'));
      };
      const timeout = setTimeout(fail, 4000);
      script.onerror = fail;
      script.onload = () => {
        if (!window.d3) return fail();
        clearTimeout(timeout);
        resolve();
      };
      document.head.append(script);
    });
  }
  function loadLayout() {
    loading ||= (async () => {
      const [module] = await Promise.all([window.loadGraphitiModule('lineage.js'), loadD3()]);
      return (loadedLayout = module.layoutLineage);
    })();
    return loading;
  }
  window.renderCompactLineage = function (options) {
    if (!options.entries.length) return renderLineage(options);
    let destroyed = false;
    let control;
    const { container } = options;
    const unavailable = (error) => {
      if (!destroyed) {
        container.removeAttribute('aria-busy');
        window.showGraphitiError(
          container,
          'The lineage could not load or render. Search remains available.',
          error,
          options.onRetry,
        );
      }
    };
    if (loadedLayout) {
      try {
        return renderLineage({ ...options, graphitiLayout: loadedLayout });
      } catch (error) {
        unavailable(error);
        return null;
      }
    }
    container.setAttribute('aria-busy', 'true');
    loadLayout()
      .then((graphitiLayout) => {
        if (destroyed) return;
        container.removeAttribute('aria-busy');
        control = renderLineage({ ...options, graphitiLayout });
      })
      .catch(unavailable);
    return {
      snapshot: () => control?.snapshot() || { scale: options.scale || 1, left: 0, top: 0 },
      destroy() {
        destroyed = true;
        control?.destroy();
        container.removeAttribute('aria-busy');
      },
    };
  };
})();
