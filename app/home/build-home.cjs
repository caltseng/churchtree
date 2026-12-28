const fs = require('fs'),
  path = require('path');
const countryOutline = require('../country-history/outlines.cjs');
const root = path.resolve(__dirname, '../..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const { esc } = require('../shared/html-escape.js');
const shell = require('../scripts/page-shell.cjs');
const { graphitiDirectory } = require('../scripts/build-graphiti.cjs');
function page(
  template,
  {
    title,
    description,
    route = '',
    prefix = '../',
    skipLabel,
    footerContent,
    showBrand = false,
    pageName,
    skipTarget = 'explore',
    headerClass,
  },
) {
  const headerOptions = { className: headerClass, pageName, prefix, skipTarget, skipLabel };
  const renderHeader = (content) =>
    pageName ? shell.header({ ...headerOptions, content }) : shell.siteHeader({ ...headerOptions, content });
  return template
    .replace(/\{\{header\}\}\s*<!--HEADER-CONTENT-->([\s\S]*?)<!--HEADER-END-->/, (_, content) => renderHeader(content))
    .replace(/\{\{(head|header|footer|graphitiDirectory)\}\}/g, (_, key) =>
      ({
        head: () => shell.head({ title, description, canonical: `https://${config.domain}/${route}`, prefix }),
        header: () => renderHeader(''),
        footer: () => shell.footer({ className: 'home-footer', content: footerContent, prefix, showBrand }),
        graphitiDirectory: () => graphitiDirectory,
      })[key](),
    );
}
const excerpt = (text, limit = 120) =>
  text.length <= limit ? text : text.slice(0, text.lastIndexOf(' ', limit)).replace(/[,;:]$/, '') + '…';
const standardsPreview = (id) => {
  const sheet = (body) =>
    `<div class="standard-preview ${id}" aria-hidden="true"><div class="sheet back"></div><div class="sheet middle"></div><div class="sheet front"><span class="ribbon"></span>${body}</div></div>`;
  if (id === 'wcf') {
    const { chapters } = require('../../history/westminster/content.json');
    const [first] = chapters;
    return sheet(
      `<span class="sheet-kicker">THE WESTMINSTER CONFESSION</span><p class="sheet-title"><span class="sheet-numeral">I.</span> ${esc(first.title)}</p><p class="sheet-text ink">${esc(excerpt(first.sections[0]))}</p><div class="page-mark">CHAPTER I <span>01 / ${String(chapters.length).padStart(2, '0')}</span></div>`,
    );
  }
  const questions = require(`../../history/westminster/${id}/questions.json`);
  const [first] = questions;
  return sheet(
    `<span class="sheet-kicker">${id === 'wsc' ? 'SHORTER' : 'LARGER'} CATECHISM</span><p class="sheet-question"><b>Q. ${first.number}</b> ${esc(first.question)}</p><p class="sheet-answer ink"><b>A.</b> ${esc(excerpt(first.answer))}</p><div class="page-mark">QUESTION ${first.number} <span>OF ${questions.length}</span></div>`,
  );
};
function validatePages(pages) {
  const ids = new Set();
  for (const page of pages) {
    if (ids.has(page.id)) throw Error('Duplicate page ID ' + page.id);
    ids.add(page.id);
    if (!/^[a-z0-9-]+\/$/.test(page.path)) throw Error('Expected a relative page directory');
  }
}
function westminsterTiles(pages) {
  validatePages(pages);
  return pages
    .map(
      (page) =>
        `<a class="tool-card" data-id="${esc(page.id)}" href="../${esc(page.path)}"><div class="card-preview ${esc(page.id)}">${standardsPreview(page.id)}</div><div class="card-copy"><p class="eyebrow">${esc(page.kind)}</p><h3>${esc(page.title)}</h3><p>${esc(page.description)}</p><ul class="tags">${page.tags.map((tag) => `<li>${esc(tag)}</li>`).join('')}</ul><span class="card-action">${esc(page.action)} <span aria-hidden="true">→</span></span></div></a>`,
    )
    .join('\n');
}
validatePages(config.pages);
const approvedCards = require('./home-cards.cjs');
const homeItems = config.pages.map((entry) => {
  const design = approvedCards.find((card) => card.route === entry.path);
  if (!design) throw Error('Missing approved home card for ' + entry.path);
  const links =
    entry.id === 'global-church'
      ? config.countryHistories.map((country) => [country.title, country.path])
      : entry.id === 'westminster'
        ? config.westminsterDocuments.map((document) => [
            { wcf: 'Confession', wsc: 'Shorter', wlc: 'Larger' }[document.id] || document.title,
            document.path,
          ])
        : undefined;
  return {
    ...design,
    id: entry.id,
    title: entry.title,
    route: entry.path,
    links,
  };
});
homeItems.sort(
  (a, b) =>
    approvedCards.findIndex((card) => card.route === a.route) -
    approvedCards.findIndex((card) => card.route === b.route),
);
let html = page(fs.readFileSync(path.join(root, 'app/templates/home.html'), 'utf8'), {
  title: 'Main Branch · Follow a rabbit trail',
  description:
    'Explore fresh ways to live and learn as a Christian through history, foundational texts, music and data.',
  prefix: './',
  headerClass: 'home-header site-nav',
  skipLabel: 'Skip to explorations',
  footerContent:
    '<strong>Follow your curiosity. Keep the sources.</strong><span>History, Scripture, music, and the world outside your window.</span><a href="https://trainyobrain.com/">TrainYoBrain &#8599;</a><a href="https://calebtseng.com/" target="_blank" rel="noopener">About me &#8599;</a>',
})
  .replace('{{items}}', () => JSON.stringify(homeItems).replaceAll('<', '\\u003c'))
  .replace(
    '{{fallback}}',
    homeItems
      .map(
        (item) =>
          `<article><h2><a href="${esc(item.route)}">${esc(item.title)}</a></h2><p>${esc(item.desc)}</p></article>`,
      )
      .join('\n'),
  );
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built landing: ' + config.pages.length + ' exploration tiles.');
const collection = page(fs.readFileSync(path.join(root, 'app/templates/westminster-standards.html'), 'utf8'), {
  title: 'Westminster Standards · Main Branch',
  description:
    'Read the Westminster Confession of Faith, Shorter Catechism and Larger Catechism, with complete texts, document navigation and edition sources.',
  route: 'westminster-standards/',
  pageName: 'Westminster Standards',
  skipLabel: 'Skip to readings',
  footerContent:
    '<a href="../#explore">All explorations</a><p>Source and edition information accompanies each document.</p>',
}).replace('{{tiles}}', westminsterTiles(config.westminsterDocuments));
fs.mkdirSync(path.join(root, 'westminster-standards'), { recursive: true });
fs.writeFileSync(path.join(root, 'westminster-standards/index.html'), collection);
console.log('Built Westminster collection: ' + config.westminsterDocuments.length + ' readers.');
validatePages(config.countryHistories);
for (const country of config.countryHistories) {
  if (!fs.existsSync(path.join(root, country.source, 'data.cjs')))
    throw Error('Missing country input: ' + country.source + '/data.cjs');
}
const countryTiles = config.countryHistories
  .map(
    (country) =>
      `<a class="tool-card country-card" data-id="${esc(country.id)}" href="../${esc(country.path)}" aria-labelledby="${esc(country.id)}-name" aria-describedby="${esc(country.id)}-description"><div class="country-map" aria-hidden="true"><span class="country-north">N</span>${countryOutline(country.outline)}<span class="country-map-label">COUNTRY HISTORY</span></div><div class="card-copy"><h3 id="${esc(country.id)}-name">${esc(country.title)}</h3><p id="${esc(country.id)}-description">${esc(country.description)}</p><span class="card-action">${esc(country.action)} <span aria-hidden="true">→</span></span></div></a>`,
  )
  .join('\n');
const countries = page(fs.readFileSync(path.join(root, 'app/templates/global-church.html'), 'utf8'), {
  title: 'The global church · Main Branch',
  description: 'Choose a sourced country history, with selected episodes, source credit and explicit coverage gaps.',
  route: 'global-church/',
  pageName: 'The global church',
  skipLabel: 'Skip to countries',
  footerContent:
    '<a href="../#explore">All explorations</a><p>Source credit and coverage limits accompany each history.</p>',
}).replace('{{tiles}}', countryTiles);
fs.mkdirSync(path.join(root, 'global-church'), { recursive: true });
fs.writeFileSync(path.join(root, 'global-church/index.html'), countries);
console.log('Built global church: ' + config.countryHistories.length + ' country histories.');
fs.mkdirSync(path.join(root, 'church-history'), { recursive: true });
fs.writeFileSync(
  path.join(root, 'church-history/index.html'),
  page(fs.readFileSync(path.join(root, 'app/templates/church-history.html'), 'utf8'), {
    title: 'Church History · Main Branch',
    description:
      'Explore church history with Main Branch: interactive maps and timelines of Christian traditions, with sourced histories.',
    route: 'church-history/',
    pageName: 'Church History',
    headerClass: 'explorer-header',
    skipTarget: 'graph',
    skipLabel: 'Skip to church history graph',
  }),
);
