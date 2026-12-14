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

  function overviewPositions(entries, width, positions) {
    let height = 0;
    const rows = d3.group(entries, (n) => majorRows[n.family] ?? 5);
    const cardsPerRow = 1 + Math.floor((width - 240) / 220);
    let row = 0;
    for (const [, members] of [...rows].sort(([a], [b]) => a - b)) {
      for (let start = 0; start < members.length; start += cardsPerRow) {
        const cards = members.slice(start, start + cardsPerRow);
        const y = 35 + row++ * 112;
        cards.forEach((n, i) =>
          positions.set(n.id, { x: 30 + (i * (width - 240)) / Math.max(1, cards.length - 1), y }),
        );
        height = y + 100;
      }
    }
    return height;
  }

  function chronologyPositions(entries, edges, width, positions) {
    let height = 0;
    const ordered = [...entries].sort(
      (a, b) => (a.context ? -1 : b.context ? 1 : 0) || a.start_year - b.start_year || a.id.localeCompare(b.id),
    );
    const branchLayout = window.ChurchTimelineModel.branchLanes(entries, edges);
    let lastYear = null,
      row = -1;
    const spacing = Math.min(235, (width - 250) / Math.max(1, branchLayout.count - 1));
    for (const n of ordered) {
      if (!n.context && n.start_year !== lastYear) {
        row++;
        lastYear = n.start_year;
      }
      let py = n.context ? 25 : 155 + row * 94;
      const slot = branchLayout.positions.get(n.id) || 0,
        px = 25 + slot * spacing;
      // Compact chronology may add vertical room to keep full-size cards legible.
      for (const previous of positions.values())
        if (Math.abs(previous.x - px) < 220 && py < previous.y + 65) py = previous.y + 65;
      positions.set(n.id, { x: px, y: py });
      height = Math.max(height, py + 100);
    }
    return height;
  }

  // Route each overlapping connection through its own side channel. Horizontal
  // portions use gutters between rows rather than cutting through node cards.
  function assignLanes(edges, positions) {
    const lanes = [];
    edges.sort((a, b) => positions.get(a.from_id).y - positions.get(b.from_id).y);
    for (const e of edges) {
      const a = positions.get(e.from_id),
        b = positions.get(e.to_id);
      const lo = Math.min(a.y, b.y),
        hi = Math.max(a.y, b.y);
      let lane = lanes.findIndex((spans) => spans.every((s) => hi < s[0] || lo > s[1]));
      if (lane < 0) {
        lane = lanes.length;
        lanes.push([]);
      }
      lanes[lane].push([lo, hi]);
      e.lane = lane;
    }
    return lanes.length;
  }

  function edgePath(e, entries, positions) {
    const a = positions.get(e.from_id),
      b = positions.get(e.to_id);
    if (a.y === b.y) {
      const yy = a.y - 17 - (e.lane % 3) * 6;
      return `M${a.x + 102},${a.y} C${a.x + 102},${yy} ${b.x + 102},${yy} ${b.x + 102},${b.y - 3}`;
    }
    const sx = a.x + 102,
      sy = a.y + 54,
      tx = b.x + 102,
      ty = b.y;
    const blockers = entries
      .filter((n) => n.id !== e.from_id && n.id !== e.to_id)
      .map((n) => positions.get(n.id))
      .filter(
        (p) =>
          p.y + 54 > Math.min(sy, ty) &&
          p.y < Math.max(sy, ty) &&
          p.x < Math.max(sx, tx) + 12 &&
          p.x + 205 > Math.min(sx, tx) - 12,
      );
    if (!blockers.length && ty > sy)
      return `M${sx},${sy} C${sx},${(sy + ty) / 2} ${tx},${(sy + ty) / 2} ${tx},${ty - 3}`;
    const involved = [a, b, ...blockers],
      left = Math.max(15, Math.min(...involved.map((p) => p.x)) - 22 - (e.lane % 4) * 9),
      r = Math.max(...involved.map((p) => p.x)) + 230 + (e.lane % 4) * 9;
    const channel = Math.abs(sx - left) + Math.abs(tx - left) < Math.abs(sx - r) + Math.abs(tx - r) ? left : r;
    const y1 = sy + 12 + (e.lane % 3) * 4,
      y2 = ty - 14 - (e.lane % 3) * 4;
    const points = [
      [sx, sy],
      [sx, y1],
      [channel, y1],
      [channel, y2],
      [tx, y2],
      [tx, ty - 3],
    ];
    const p = d3.path();
    p.moveTo(...points[0]);
    for (let i = 1; i < points.length - 1; i++) {
      p.arcTo(...points[i], ...points[i + 1], 5);
    }
    p.lineTo(...points.at(-1));
    return p.toString();
  }

  function drawEdges(scene, svg, edges, entries, positions, onConnection) {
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
      .attr('d', (e) => e.graphitiPath || edgePath(e, entries, positions))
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
    const positions = new Map(),
      width = Math.max(650, container.clientWidth - 20);
    let height;
    let laneCount = 0;
    let lineage;
    if (graphitiLayout) {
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
        container.innerHTML =
          '<p class="empty" role="alert">The lineage could not be laid out. Please use the timeline or search.</p>';
        throw new Error(`Graphiti rejected the lineage: ${JSON.stringify(result.diagnostics)}`);
      }
      lineage = result.value;
      lineage.nodes.forEach((card) => positions.set(card.node.id, { x: card.x, y: card.y }));
      const routes = new Map(lineage.edges.map((route) => [route.edge.id, route.path]));
      edges.forEach((edge) => {
        edge.graphitiPath = routes.get(edge.id);
      });
      height = lineage.bounds.height;
    } else {
      // The former D3 layout runs only after a Graphiti asset load failure.
      height = overview
        ? overviewPositions(entries, width, positions)
        : chronologyPositions(entries, edges, width, positions);
      laneCount = assignLanes(edges, positions);
    }
    const right = overview ? width - 5 : Math.max(...[...positions.values()].map((p) => p.x + 205)) + 25;
    const actualWidth = lineage
      ? Math.max(width, lineage.bounds.width)
      : overview
        ? width
        : Math.max(width, right + laneCount * 16 + 25);
    height = Math.max(height, container.clientHeight - 20);
    const svg = d3
      .select(container)
      .append('svg')
      .attr('width', actualWidth)
      .attr('height', height)
      .attr('data-renderer', lineage ? 'graphiti-lineage' : 'fallback-lineage')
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
    if (lineage) {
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
    }
    const control = window.ChurchTimelineModel.graphGestures(container, svg, scene, actualWidth, height, scale);
    drawEdges(scene, svg, edges, entries, positions, onConnection);
    drawCards(scene, entries, positions, { selected, isActive, label, onNode });
    return control;
  }

  const scriptURL = document.currentScript.src;
  let loading;
  let loadedLayout;
  function loadLayout() {
    loading ||= Promise.race([
      import(new URL('./graphiti/lineage.js', scriptURL)),
      new Promise((resolve, reject) => setTimeout(() => reject(new Error('Graphiti lineage assets timed out')), 4000)),
    ]).then(
      (module) => (loadedLayout = module.layoutLineage),
      (error) => {
        console.error('Graphiti lineage assets unavailable', error);
        return null;
      },
    );
    return loading;
  }
  window.renderCompactLineage = function (options) {
    if (!options.entries.length) return renderLineage(options);
    if (loadedLayout) return renderLineage({ ...options, graphitiLayout: loadedLayout });
    let destroyed = false;
    let control;
    options.container.setAttribute('aria-busy', 'true');
    loadLayout().then((graphitiLayout) => {
      if (destroyed) return;
      options.container.removeAttribute('aria-busy');
      if (!graphitiLayout) {
        const note = document.createElement('p');
        note.setAttribute('role', 'status');
        note.textContent = 'Graphiti is unavailable. Showing the fallback lineage.';
        options.container.append(note);
      }
      try {
        control = renderLineage({ ...options, graphitiLayout });
      } catch (error) {
        options.container.innerHTML =
          '<p class="empty" role="alert">The lineage could not be laid out. Please use the timeline or search.</p>';
        console.error('Lineage rendering failed', error);
      }
    });
    return {
      snapshot: () => control?.snapshot() || { scale: options.scale || 1, left: 0, top: 0 },
      destroy() {
        destroyed = true;
        control?.destroy();
        options.container.removeAttribute('aria-busy');
      },
    };
  };
})();
