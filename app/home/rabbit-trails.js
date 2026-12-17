'use strict';
const items = JSON.parse(document.querySelector('#home-items').textContent);
function art(type) {
  const drawings = {
    globe:
      '<g class="meridians"><ellipse cx="100" cy="90" rx="33" ry="70"/><ellipse cx="100" cy="90" rx="59" ry="70"/></g><circle cx="100" cy="90" r="70"/><ellipse cx="100" cy="90" rx="70" ry="25"/><path d="M30 90H170M100 20V160"/><circle class="dot" cx="139" cy="63" r="5"/><circle class="dot" cx="65" cy="112" r="5"/>',
    branch:
      '<path d="M100 168V105Q100 88 50 65V25M100 105Q100 82 150 65V25M100 105V32M50 65Q50 47 20 47M150 65Q150 47 181 47"/><circle cx="100" cy="168" r="6"/><circle cx="50" cy="25" r="6"/><circle cx="100" cy="32" r="6"/><circle cx="150" cy="25" r="6"/><circle cx="20" cy="47" r="5"/><circle cx="181" cy="47" r="5"/>',
    music:
      '<rect x="22" y="69" width="12" height="48" rx="6"/><rect x="46" y="45" width="12" height="96" rx="6"/><rect x="70" y="28" width="12" height="130" rx="6"/><rect x="94" y="57" width="12" height="72" rx="6"/><rect x="118" y="19" width="12" height="148" rx="6"/><rect x="142" y="43" width="12" height="100" rx="6"/><rect x="166" y="65" width="12" height="55" rx="6"/>',
    book: '<g class="page"><path d="M100 42Q62 20 20 39V145Q62 128 100 149Q138 128 180 145V39Q138 20 100 42V149M35 64Q61 53 84 66M35 84Q61 73 84 86M35 104Q61 93 84 106M116 66Q141 53 165 64M116 86Q141 73 165 84M116 106Q141 93 165 104"/></g>',
    map: '<path d="M25 42L71 28L129 47L175 31V144L129 161L71 140L25 158ZM71 28V140M129 47V161"/><path d="M44 111Q91 128 111 75Q134 30 157 74" stroke-dasharray="4 6"/><g class="plane"><path d="M113 70L138 80L121 85L118 100L113 70Z"/></g><path d="M43 105L47 109L43 113L39 109ZM153 74A6 6 0 1 1 165 74A6 6 0 1 1 153 74"/>',
    dots: Array.from(
      { length: 25 },
      (_, i) =>
        '<circle cx="' +
        (36 + (i % 5) * 32) +
        '" cy="' +
        (28 + Math.floor(i / 5) * 32) +
        '" r="' +
        (i < 15 ? 10 : 6) +
        '" opacity="' +
        (i < 15 ? 1 : 0.45) +
        '"/>',
    ).join(''),
  };
  return '<svg class="art ' + type + '-art" viewBox="0 0 200 185" aria-hidden="true">' + drawings[type] + '</svg>';
}
const board = document.querySelector('#explore');
const positions = new Map();
const cardSizes = new Map();
const cards = [];
const fineHover = matchMedia('(hover: hover) and (pointer: fine)');
let expanded = null,
  layout = 'scattered',
  shuffleCount = 0,
  topZ = items.length;
let closeTimer = null,
  dismissed = null,
  drag = null,
  suppressFocus = false,
  lastSurprise = -1;
function announce(message) {
  document.querySelector('#announcer').textContent = message;
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function setPosition(card, x, y, rot) {
  card.style.setProperty('--x', Math.round(x) + 'px');
  card.style.setProperty('--y', Math.round(y) + 'px');
  card.style.setProperty('--rot', rot + 'deg');
  positions.set(card.dataset.id, { x, y, rot });
}
function measureCard(card, isExpanded) {
  const state = isExpanded ? 'expanded' : 'collapsed';
  let sizes = cardSizes.get(card);
  if (!sizes) {
    sizes = {};
    cardSizes.set(card, sizes);
  }
  if (sizes[state]) return sizes[state];
  const measure = card.cloneNode(true);
  measure.className = 'toy measuring' + (isExpanded ? ' is-expanded' : '');
  measure.setAttribute('aria-hidden', 'true');
  measure.inert = true;
  measure.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  board.appendChild(measure);
  const size = { width: measure.offsetWidth, height: measure.offsetHeight };
  measure.remove();
  sizes[state] = size;
  return size;
}
function closeCard({ restoreFocus = false, dismiss = false } = {}) {
  clearTimeout(closeTimer);
  if (!expanded) return;
  const card = expanded;
  if (dismiss) dismissed = card;
  expanded = null;
  card.classList.remove('is-expanded');
  card.querySelector('.toy-trigger').setAttribute('aria-expanded', 'false');
  const details = card.querySelector('.toy-details');
  details.inert = true;
  details.setAttribute('aria-hidden', 'true');
  if (
    restoreFocus ||
    details.contains(document.activeElement) ||
    document.activeElement === card.querySelector('.toy-close')
  ) {
    suppressFocus = true;
    card.querySelector('.toy-trigger').focus({ preventScroll: true });
    suppressFocus = false;
  }
}
function openCard(card) {
  if (drag || dismissed === card) return;
  clearTimeout(closeTimer);
  if (expanded === card) return;
  closeCard();
  const pos = positions.get(card.dataset.id);
  if (!pos) return;
  const width = Math.min(340, board.clientWidth - 28);
  const collapsed = measureCard(card, false);
  card.style.setProperty('--expanded-width', width + 'px');
  const height = measureCard(card, true).height;
  const x = clamp(pos.x - (width - collapsed.width) / 2, 12, board.clientWidth - width - 12);
  const y = clamp(pos.y - (height - collapsed.height) / 2, 12, board.clientHeight - height - 12);
  card.style.setProperty('--open-x', Math.round(x) + 'px');
  card.style.setProperty('--open-y', Math.round(y) + 'px');
  card.style.zIndex = String(++topZ);
  expanded = card;
  card.classList.add('is-expanded');
  card.querySelector('.toy-trigger').setAttribute('aria-expanded', 'true');
  const details = card.querySelector('.toy-details');
  details.inert = false;
  details.setAttribute('aria-hidden', 'false');
}
function scheduleClose(card) {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    if (expanded === card && !card.contains(document.activeElement)) closeCard();
  }, 150);
}
items.forEach((item, index) => {
  const card = document.createElement('article');
  card.className = 'toy';
  card.dataset.id = item.id;
  card.style.setProperty('--toy-bg', item.color);
  card.style.zIndex = String(index + 1);
  const top = document.createElement('div');
  top.className = 'toy-top';
  top.innerHTML =
    '<span>' +
    String(index + 1).padStart(2, '0') +
    ' / ' +
    item.kind.toUpperCase() +
    '</span><span class="grip" aria-hidden="true">\u283f</span>';
  const close = document.createElement('button');
  close.className = 'toy-close';
  close.type = 'button';
  close.textContent = '\u00d7';
  close.setAttribute('aria-label', 'Close ' + item.title + ' details');
  close.addEventListener('click', () => closeCard({ restoreFocus: true, dismiss: true }));
  top.appendChild(close);
  const direct = item.id === 'prayer-globe';
  const trigger = document.createElement(direct ? 'a' : 'button');
  trigger.className = 'toy-trigger';
  if (direct) trigger.href = item.route;
  else trigger.type = 'button';
  trigger.setAttribute('aria-label', 'Explore ' + item.title);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'details-' + item.id);
  trigger.innerHTML =
    '<span class="toy-visual" style="display:block">' +
    art(item.art) +
    '</span><span class="toy-title"><span class="toy-title-text">' +
    item.title +
    '</span><span class="arrow" aria-hidden="true">\u2197</span></span><span class="toy-sub">' +
    item.short +
    '</span>';
  if (!direct)
    trigger.addEventListener('click', () => {
      dismissed = null;
      openCard(card);
    });
  const details = document.createElement('div');
  details.className = 'toy-details';
  details.id = 'details-' + item.id;
  details.inert = true;
  details.setAttribute('aria-hidden', 'true');
  const inner = document.createElement('div');
  inner.className = 'toy-details-inner';
  const description = document.createElement('p');
  description.className = 'toy-description';
  description.textContent = item.desc;
  const meta = document.createElement('p');
  meta.className = 'toy-meta';
  meta.textContent = item.meta;
  inner.append(description, meta);
  if (item.links) {
    const links = document.createElement('div');
    links.className = 'toy-links';
    item.links.forEach(([label, path]) => {
      const a = document.createElement('a');
      a.textContent = label + ' \u2197';
      a.href = path;
      links.appendChild(a);
    });
    inner.appendChild(links);
  }
  const action = document.createElement('a');
  action.className = 'toy-action';
  action.href = item.route;
  action.innerHTML = '<span>' + item.action + '</span><span class="arrow" aria-hidden="true">\u2197</span>';
  inner.appendChild(action);
  details.appendChild(inner);
  card.append(top, trigger, details);
  board.appendChild(card);
  cards.push(card);
  card.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  trigger.addEventListener('pointerenter', (event) => {
    clearTimeout(closeTimer);
    if (event.pointerType === 'mouse' && fineHover.matches && !drag && !dismissed) openCard(card);
  });
  card.addEventListener('pointerleave', (event) => {
    if (dismissed === card) dismissed = null;
    if (event.pointerType === 'mouse' && !drag) scheduleClose(card);
  });
  card.addEventListener('focusin', () => {
    if (!suppressFocus && (!direct || fineHover.matches)) openCard(card);
  });
  card.addEventListener('focusout', (event) => {
    if (!card.contains(event.relatedTarget)) {
      if (dismissed === card) dismissed = null;
      if (!fineHover.matches || !card.matches(':hover')) scheduleClose(card);
    }
  });
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeCard({ restoreFocus: true, dismiss: true });
    }
  });
  top.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    event.preventDefault();
    const rect = card.getBoundingClientRect(),
      boardRect = board.getBoundingClientRect();
    const offsetX = event.clientX - rect.left,
      offsetY = event.clientY - rect.top;
    closeCard();
    dismissed = null;
    card.classList.add('dragging');
    card.style.zIndex = String(++topZ);
    const x = clamp(
      event.clientX - boardRect.left - Math.min(offsetX, card.offsetWidth - 12),
      7,
      board.clientWidth - card.offsetWidth - 7,
    );
    const y = clamp(
      event.clientY - boardRect.top - Math.min(offsetY, top.offsetHeight - 2),
      9,
      board.clientHeight - card.offsetHeight - 12,
    );
    setPosition(card, x, y, 0);
    drag = { card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x, y };
    top.setPointerCapture(event.pointerId);
  });
  top.addEventListener('pointermove', (event) => {
    if (!drag || drag.card !== card || drag.pointerId !== event.pointerId) return;
    const x = clamp(drag.x + event.clientX - drag.startX, 7, board.clientWidth - card.offsetWidth - 7);
    const y = clamp(drag.y + event.clientY - drag.startY, 9, board.clientHeight - card.offsetHeight - 12);
    setPosition(card, x, y, 0);
  });
  const endDrag = (event) => {
    if (!drag || drag.card !== card || drag.pointerId !== event.pointerId) return;
    drag = null;
    card.classList.remove('dragging');
  };
  top.addEventListener('pointerup', endDrag);
  top.addEventListener('pointercancel', endDrag);
  top.addEventListener('lostpointercapture', endDrag);
});
function layoutCards(mode, { shuffle = false, keepOpen = false } = {}) {
  // A refresh keeps only a card the user is still on; one awaiting its hover/focus close closes as before.
  const open =
    keepOpen && expanded && (expanded.contains(document.activeElement) || expanded.matches(':hover')) ? expanded : null;
  if (!open) {
    closeCard();
    dismissed = null;
  }
  const width = board.clientWidth,
    height = board.clientHeight,
    mobile = width < 530;
  const normalized = mobile
    ? [
        [0.04, 0.04],
        [0.94, 0.09],
        [0.04, 0.37],
        [0.94, 0.43],
        [0.06, 0.77],
        [0.94, 0.8],
      ]
    : [
        [0.04, 0.1],
        [0.46, 0.025],
        [0.94, 0.11],
        [0.02, 0.81],
        [0.5, 0.84],
        [0.96, 0.79],
      ];
  let order = cards.map((_, i) => i);
  if (shuffle) {
    shuffleCount++;
    const shift = 1 + (shuffleCount % Math.max(1, cards.length - 1));
    order = order.map((i) => (i + shift) % cards.length);
    if (shuffleCount % 2) order.reverse();
  }
  cards.forEach((card, i) => {
    const size = measureCard(card, false),
      cw = size.width,
      ch = size.height;
    let x,
      y,
      rot = 0;
    if (mode === 'tidy') {
      const cols = mobile ? 2 : 3,
        rows = Math.ceil(cards.length / cols),
        gap = mobile ? (width < 300 ? 10 : 12) : 22;
      const totalWidth = cols * cw + (cols - 1) * gap,
        spaceX = (width - totalWidth) / 2,
        spaceY = (height - rows * ch) / (rows + 1);
      x = spaceX + (i % cols) * (cw + gap);
      y = spaceY + Math.floor(i / cols) * (ch + spaceY);
    } else {
      const [nx, ny] = normalized[order[i] % normalized.length];
      x = nx * (width - cw);
      y = ny * (height - ch);
      rot = [-6, 5, -4, 4, -5, 6][(i + shuffleCount) % 6];
    }
    const padding = width < 300 ? 6 : 10;
    const radians = (Math.abs(rot) * Math.PI) / 180;
    const insetX = Math.max(padding, (cw * Math.cos(radians) + ch * Math.sin(radians) - cw) / 2 + 2);
    const insetY = Math.max(17, (ch * Math.cos(radians) + cw * Math.sin(radians) - ch) / 2 + 2);
    setPosition(card, clamp(x, insetX, width - cw - insetX), clamp(y, insetY, height - ch - insetY), rot);
  });
  if (open) {
    // Re-place the open card for the new layout without closing it: closing would make its details inert
    // while focus stays on the trigger, so a keyboard user could not reach them until focus moved away.
    expanded = null;
    openCard(open);
  }
}
document.querySelector('#shuffle').addEventListener('click', () => {
  layout = 'scattered';
  layoutCards(layout, { shuffle: true });
  announce('Cards mixed up. Hover, tap, or focus any card to explore.');
});
document.querySelector('#tidy').addEventListener('click', () => {
  layout = 'tidy';
  layoutCards(layout);
  announce('Cards arranged in a tidy grid.');
});
document.querySelector('#surprise').addEventListener('click', () => {
  const options = cards.map((_, i) => i).filter((i) => i !== lastSurprise);
  lastSurprise = options[Math.floor(Math.random() * options.length)];
  const card = cards[lastSurprise];
  dismissed = null;
  openCard(card);
  suppressFocus = true;
  card.querySelector('.toy-trigger').focus({ preventScroll: true });
  suppressFocus = false;
  board.scrollIntoView({ behavior: motionPaused ? 'instant' : 'smooth', block: 'center' });
  announce('Try ' + items[lastSurprise].title + '. The details are open on its card.');
});
document.addEventListener('pointerdown', (event) => {
  if (expanded && !event.target.closest('.toy') && !event.target.closest('#surprise')) closeCard();
});
const motionMedia = matchMedia('(prefers-reduced-motion: reduce)');
let motionPaused = motionMedia.matches;
motionMedia.addEventListener('change', (event) => {
  motionPaused = event.matches;
});
let layoutFrame = null;
function refreshLayout() {
  cardSizes.clear();
  if (layoutFrame !== null) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = null;
    layoutCards(layout, { keepOpen: true });
  });
}
new ResizeObserver(refreshLayout).observe(board);
let viewportWidth = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === viewportWidth) return;
  viewportWidth = innerWidth;
  refreshLayout();
});
document.fonts.addEventListener('loadingdone', refreshLayout);
document.fonts.ready.then(refreshLayout);
document.documentElement.classList.add('playground-ready');
layoutCards(layout);
