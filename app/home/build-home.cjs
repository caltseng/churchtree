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
const history = `<svg viewBox="0 0 500 210" role="img" aria-label="Paths diverging and reconnecting in a history graph"><g fill="none" stroke-width="2.5"><path class="preview-path" d="M70 105H150C200 105 190 45 245 45H420M150 105H245C300 105 290 165 345 165H420"/><path class="preview-split" d="M245 45C300 45 290 105 345 105H420"/></g><g class="preview-node"><circle cx="70" cy="105" r="9"/><circle cx="245" cy="45" r="9"/><circle cx="245" cy="105" r="9"/><circle cx="345" cy="165" r="9"/><circle cx="420" cy="45" r="9"/><circle cx="420" cy="105" r="9"/><circle cx="420" cy="165" r="9"/></g><g class="preview-label"><text x="48" y="142">ROOTS</text><text x="205" y="198">BRANCHES</text><text x="378" y="198">CONNECTIONS</text></g></svg>`;
const reader = `<div class="book-preview" aria-hidden="true"><div class="book-margin">I</div><div class="book-page"><span>THE WESTMINSTER CONFESSION</span><h3>Of the Holy Scripture</h3><div class="reading-line long"></div><div class="reading-line"></div><div class="reading-line long"></div><div class="reading-line short"></div><div class="page-mark">CHAPTER I <span>01 / 33</span></div></div></div>`;
const affiliation = `<svg viewBox="0 0 500 210" aria-hidden="true"><g fill="none" transform="rotate(-90 150 95)"><circle cx="150" cy="95" r="55" stroke="var(--ct-accent)" stroke-width="34" stroke-dasharray="214 346"/><circle cx="150" cy="95" r="55" stroke="var(--ct-axis)" stroke-width="34" stroke-dasharray="0 218 100 346"/><circle cx="150" cy="95" r="55" stroke="var(--ct-accent)" stroke-opacity=".45" stroke-width="34" stroke-dasharray="0 322 22 346"/></g><path d="M215 95H285" stroke="var(--ct-axis)" stroke-width="2" stroke-dasharray="5 5"/><g fill="none" transform="rotate(-90 360 95)"><circle cx="360" cy="95" r="38" stroke="var(--ct-accent)" stroke-width="24" stroke-dasharray="155 239"/><circle cx="360" cy="95" r="38" stroke="var(--ct-axis)" stroke-width="24" stroke-dasharray="0 159 76 239"/></g><text x="85" y="185" class="preview-label">FAMILIES · DENOMINATIONS · TRADITIONS</text></svg>`;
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
const countryHistory = `<svg viewBox="0 0 500 210" aria-hidden="true"><g class="preview-label"><text x="50" y="35">CHINA · SELECTED EPISODES</text><text x="50" y="190">635</text><text x="420" y="190">2024</text></g><g fill="none" stroke-width="2.5"><path class="preview-path" d="M50 160H450M70 75H155M220 105H295M335 75H420M355 130H440"/></g><g class="preview-node"><circle cx="70" cy="75" r="7"/><circle cx="155" cy="75" r="7"/><circle cx="220" cy="105" r="7"/><circle cx="295" cy="105" r="7"/><circle cx="335" cy="75" r="7"/><circle cx="420" cy="75" r="7"/><circle cx="355" cy="130" r="7"/><circle cx="440" cy="130" r="7"/></g></svg>`;
const collectionPreview = reader
  .replace('THE WESTMINSTER CONFESSION', 'WESTMINSTER STANDARDS')
  .replace('Of the Holy Scripture', 'Confession &amp; catechisms')
  .replace('CHAPTER I <span>01 / 33</span>', 'THREE READINGS');
const globalPreview = countryHistory
  .replace('CHINA · SELECTED EPISODES', 'COUNTRY HISTORIES · SELECTED EPISODES')
  .replace('>635<', '>DATES<')
  .replace('>2024<', '>SOURCES<');
const globe = `<svg viewBox="0 0 500 210" aria-hidden="true"><circle cx="250" cy="100" r="82" fill="var(--ct-surface)" stroke="var(--ct-node-border)" stroke-width="2.5"/><g fill="none" stroke="var(--ct-axis)" stroke-width="1.5"><ellipse cx="250" cy="100" rx="38" ry="82"/><ellipse cx="250" cy="100" rx="72" ry="82"/><path d="M168 100H332M180 60H320M180 140H320"/></g><path class="preview-path" fill="none" stroke-width="2.5" d="M205 70c18-14 40-8 46 8s28 20 38 6M220 128c14 8 30 6 40-6"/><g fill="var(--ct-accent)"><circle cx="228" cy="82" r="5"/><circle cx="282" cy="112" r="5"/><circle cx="262" cy="60" r="5"/></g><text x="175" y="203" class="preview-label">COUNTRIES · CITIES · BRIEFINGS</text></svg>`;
const countryIds = new Set(config.countryHistories.map((page) => page.id));
function validatePages(pages) {
  const ids = new Set();
  for (const page of pages) {
    if (ids.has(page.id)) throw Error('Duplicate page ID ' + page.id);
    ids.add(page.id);
    if (!/^[a-z0-9-]+\/$/.test(page.path)) throw Error('Expected a relative page directory');
  }
}
function tilesFor(pages, prefix = '') {
  validatePages(pages);
  return pages
    .map(
      (page) =>
        `<a class="tool-card" data-id="${esc(page.id)}" href="${prefix}${esc(page.path)}"><div class="card-preview ${esc(page.id)}">${page.previewImage ? `<img src="${prefix}${esc(page.previewImage)}" width="256" height="256" alt="">` : page.id === 'church-history' ? history : page.id === 'global-church' || countryIds.has(page.id) ? globalPreview : page.id === 'prayer-globe' ? globe : page.id === 'us-denominations' ? affiliation : page.id === 'westminster' ? collectionPreview : standardsPreview(page.id)}</div><div class="card-copy"><p class="eyebrow">${esc(page.kind)}</p><h3>${esc(page.title)}</h3><p>${esc(page.description)}</p><ul class="tags">${page.tags.map((tag) => `<li>${esc(tag)}</li>`).join('')}</ul><span class="card-action">${esc(page.action)} <span aria-hidden="true">→</span></span></div></a>`,
    )
    .join('\n');
}
validatePages(config.pages);
const approvedCards = require('./home-cards.cjs');
const homeItems = config.pages.map((entry) => {
  const design = approvedCards.find((card) => card.route === entry.path);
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
    short: design?.short || entry.kind,
    kind: design?.kind || entry.kind,
    desc: design?.desc || entry.description,
    meta: design?.meta || entry.tags.join(' / '),
    action: design?.action || entry.action,
    color: design?.color || '#b8d7c5',
    art: design?.art || 'branch',
    links,
  };
});
homeItems.sort(
  (a, b) =>
    (approvedCards.findIndex((card) => card.route === a.route) + 1 || Infinity) -
    (approvedCards.findIndex((card) => card.route === b.route) + 1 || Infinity),
);
let html = page(fs.readFileSync(path.join(root, 'app/templates/home.html'), 'utf8'), {
  title: 'Main Branch · Follow a rabbit trail',
  description:
    'Explore fresh ways to live and learn as a Christian through history, foundational texts, music and data.',
  prefix: './',
  headerClass: 'home-header site-nav',
  skipLabel: 'Skip to explorations',
  footerContent:
    '<strong>Follow your curiosity. Keep the sources.</strong><span>History, Scripture, music, and the world outside your window.</span><a href="https://calebtseng.com/" target="_blank" rel="noopener">About me &#8599;</a>',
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
}).replace('{{tiles}}', tilesFor(config.westminsterDocuments, '../'));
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
