const shell = require('../scripts/page-shell.cjs');

// [route, desktop label, phone label, accessible name containing both visible labels]
const documents = [
  ['westminster-standards', 'Standards', 'All', 'All Westminster Standards'],
  ['wcf', 'Confession', 'WCF', 'Westminster Confession of Faith (WCF)'],
  ['wsc', 'Shorter Catechism', 'WSC', 'Westminster Shorter Catechism (WSC)'],
  ['wlc', 'Larger Catechism', 'WLC', 'Westminster Larger Catechism (WLC)'],
];

// The L2 toolbar shared by the Westminster readers: document switcher, page tools, then Info.
module.exports = function westminsterToolbar(current, tools = '') {
  const links = documents
    .map(
      ([id, label, short, name]) =>
        `<a class="toolbar-link" href="../${id}/" aria-label="${name}"${id === current ? ' aria-current="page"' : ''}><span class="long-label">${label}</span><span class="short-label">${short}</span></a>`,
    )
    .join('');
  return `<nav class="segmented" aria-label="Westminster Standards">${links}</nav>${tools}<div class="toolbar-end">${shell.infoLink('#sources')}</div>`;
};
