window.ChurchExplorerSearch = function ({ panel, nodes, label, onSelect }) {
  const input = document.getElementById('search');
  const results = document.getElementById('results');
  const status = document.getElementById('search-status');
  const more = document.getElementById('search-more');
  const pageSize = 12;
  const unavailable = 'Search unavailable.';
  let request;
  function clear() {
    request?.abort();
    results.replaceChildren();
    status.textContent = '';
    more.hidden = true;
  }
  async function search() {
    clear();
    const query = window.normalizeChurchSearch(input.value);
    panel.scrollTop = 0;
    if (!query) return [];
    request = new AbortController();
    const { signal } = request;
    status.textContent = 'Searching…';
    let matches;
    try {
      const response = await window.ContentClient.fetchContent('search', unavailable, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal,
      });
      const payload = await response.json();
      if (!Array.isArray(payload) || payload.some((result) => !nodes.has(result.id) || !Number.isInteger(result.rank)))
        throw new Error('Invalid search response.');
      matches = payload.map((result) => ({ node: nodes.get(result.id), rank: result.rank }));
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message || unavailable;
      return [];
    }
    if (signal.aborted) return [];
    if (!matches.length) {
      status.textContent = 'No matching entries.';
      return matches;
    }
    function appendResults(start) {
      const end = Math.min(start + pageSize, matches.length);
      for (const { node } of matches.slice(start, end)) {
        const button = document.createElement('button');
        button.type = 'button';
        const short = label(node);
        const title = short === node.name ? node.name : `${short} · ${node.name}`;
        const year = node.start_year ?? 'Unknown origin';
        button.textContent = `${title} · ${year} · ${node.tradition_family || 'Other'}`;
        button.onclick = () => onSelect(node.id);
        results.append(button);
      }
      status.textContent =
        end < matches.length
          ? `Showing ${end} of ${matches.length} matches`
          : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
      more.hidden = end === matches.length;
      more.onclick = () => {
        appendResults(end);
        const firstAdded = results.children[end];
        firstAdded.focus({ preventScroll: true });
        panel.scrollTop += firstAdded.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
      };
    }
    appendResults(0);
    return matches;
  }
  input.oninput = search;
  panel.onsubmit = async (e) => {
    e.preventDefault();
    const [first, second] = await search();
    const button = results.firstElementChild;
    if (first && (!second || (first.rank <= 1 && first.rank < second.rank))) button.click();
    else button?.focus();
  };
  return { search, clear };
};
