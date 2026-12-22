const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { pages } = require('./link-previews.cjs');
const countryOutline = require('../country-history/outlines.cjs');
const { esc } = require('../shared/html-escape.js');
const { countryHistories } = require('../../site.config.json');

const source = path.resolve(__dirname, '../../static');
const output = path.join(source, 'assets/link-previews');
const brand = 'assets/brand/logos/main-branch.svg';
const image = (file) => {
  const mime = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  return `<img src="data:${mime};base64,${fs.readFileSync(path.join(source, file)).toString('base64')}" alt="">`;
};
const svg = (body) => `<svg viewBox="0 0 420 400" aria-hidden="true">${body}</svg>`;
const stroke = 'stroke="var(--accent)" stroke-width="5" stroke-linecap="round" fill="none"';
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="var(--accent)"/>`;
const book = (label) =>
  svg(`<path ${stroke} d="M210 108c-42-38-113-39-162-14v205c49-25 120-24 162 14 42-38 113-39 162-14V94c-49-25-120-24-162 14v205"/>
  <text x="88" y="164" fill="var(--accent)" font-family="Arial" font-size="22" font-weight="700">${label}</text>
  <path ${stroke} opacity=".58" d="M88 192h82m-82 29h72m-72 29h83m79-87h76m-76 29h82m-82 29h65m-65 29h78"/>`);
const art = {
  home: image(brand),
  'word-made-fire': image('assets/brand/word-made-fire.png'),
  'prayer-globe': svg(`<circle cx="210" cy="199" r="143" stroke="var(--accent)" stroke-width="5" fill="#193329"/>
    <g ${stroke} opacity=".55"><ellipse cx="210" cy="199" rx="61" ry="143"/><ellipse cx="210" cy="199" rx="111" ry="143"/>
    <path d="M67 199h286M87 126h246M87 272h246"/></g>
    <path ${stroke} d="M121 171c37-62 83-53 107-28s47 20 77 8m-150 94c27-17 63-9 88 4s48 1 62-13"/>
    ${dot(151, 144)}${dot(255, 165)}${dot(194, 240)}${dot(310, 228)}`),
  'church-history': svg(`<g ${stroke}><path d="M40 198h91c60 0 42-100 108-100h146M131 198h85c54 0 49 109 108 109h61"/>
    <path d="M240 98c87 0 46 100 145 100" stroke-dasharray="2 13"/></g>
    ${dot(40, 198)}${dot(131, 198)}${dot(240, 98)}${dot(385, 98)}${dot(385, 198)}${dot(323, 307)}${dot(385, 307)}`),
  'us-denominations': svg(`<g fill="none" stroke-width="26" transform="rotate(-90 165 183)">
    <circle cx="165" cy="183" r="93" stroke="#3b5146"/>
    <circle cx="165" cy="183" r="93" stroke="var(--accent)" stroke-dasharray="300 585"/>
    <circle cx="165" cy="183" r="93" stroke="#f0c989" stroke-dasharray="0 311 140 585"/>
    </g><circle cx="319" cy="266" r="57" fill="none" stroke="#3b5146" stroke-width="19"/>
    <circle cx="319" cy="266" r="57" fill="none" stroke="var(--accent)" stroke-dasharray="178 360" stroke-width="19"/>`),
  'global-church': `<div class="outlines">${countryHistories.map(({ outline }) => countryOutline(outline)).join('')}</div>`,
  westminster:
    svg(`<g ${stroke}><rect x="88" y="105" width="75" height="195" rx="6"/><rect x="174" y="82" width="75" height="218" rx="6"/>
    <rect x="260" y="122" width="75" height="178" rx="6"/><path d="M105 153h39m47-25h39m47 40h39M105 265h39m47 0h39m47 0h39"/></g>`),
  wcf: book('CH. I'),
  wsc: book('Q. 1'),
  wlc: book('Q. 5'),
  trainyobrain: svg(`<g ${stroke}>
    <rect x="34" y="130" width="136" height="140" rx="22" fill="#243a2f"/>
    <rect x="250" y="130" width="136" height="140" rx="22" fill="#243a2f"/>
    <path d="M192 200h36m-18-18v36"/></g>
    <g fill="var(--accent)" text-anchor="middle" font-family="Arial" font-size="76" font-weight="700">
    <text x="102" y="228">7</text><text x="318" y="228">3</text></g>`),
  pink: image('standalone/pink/pink-logo.png'),
  'pink-explore': svg(
    `<g ${stroke}><rect x="82" y="93" width="204" height="227" rx="13" transform="rotate(-12 184 206)"/><rect x="132" y="82" width="204" height="227" rx="13" fill="#fff2f6"/><path d="M173 151h120m-120 49h120m-120 49h86"/></g>`,
  ),
};
const subtitles = {
  home: 'Follow a rabbit trail',
  'word-made-fire': 'Ancient words. Fresh beats.',
  trainyobrain: 'Group tiles and find the total',
  pink: 'Bright Futures',
  'pink-explore': 'Programs, news and resources',
};

function card(page) {
  const fire = page.id === 'word-made-fire';
  const pink = page.id.startsWith('pink');
  const background = fire ? '#000' : pink ? '#fff2f6' : '#14251e';
  const ink = pink ? '#55203d' : '#fcf3dc';
  const accent = fire ? '#ff681b' : pink ? '#b74576' : '#dfbd80';
  const title = page.id === 'pink' ? 'Pink Foundation' : (page.shareTitle ?? page.title);
  const illustration = page.outline ? countryOutline(page.outline) : art[page.id];
  if (!illustration) throw new Error('Missing share artwork for ' + page.id);
  return `<!doctype html><meta charset="utf-8"><style>
    * { box-sizing: border-box; } body { margin: 0; color: ${ink}; background: ${background}; --accent: ${accent}; }
    main { width: 1200px; height: 630px; padding: 72px; display: grid; grid-template-columns: 1fr 460px; gap: 36px;
      align-items: center; border-top: 9px solid ${accent}; }
    h1 { font: 700 76px/1.01 Georgia, serif; margin: 23px 0; letter-spacing: -2px; }
    p { font: 30px/1.3 Arial, sans-serif; margin: 0; } .eyebrow { font-size: 21px; font-weight: 700;
      letter-spacing: .14em; text-transform: uppercase; color: ${accent}; }
    .art { display: grid; place-items: center; } .art > img, .art > svg { width: 100%; max-height: 480px; object-fit: contain; }
    .art > img { max-width: ${fire ? 460 : 360}px; } .country-outline { fill: ${accent}; }
    .outlines { display: flex; width: 100%; gap: 7px; } .outlines > svg { flex: 1; min-width: 0; }
    </style><main><div><p class="eyebrow">${pink ? 'Concept site' : 'Main Branch'}</p><h1>${esc(title)}</h1>
    <p>${esc(subtitles[page.id] ?? page.kind)}</p></div><div class="art">${illustration}</div></main>`;
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  try {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    for (const page of pages) {
      await tab.setContent(card(page));
      await tab.screenshot({ path: path.join(output, `${page.id}.jpg`), type: 'jpeg', quality: 85 });
    }
    await tab.setViewportSize({ width: 180, height: 180 });
    await tab.setContent(`<style>body{margin:0;background:#14251e;display:grid;place-items:center;height:100vh}
      img{width:132px;height:132px}</style>${image(brand)}`);
    await tab.screenshot({ path: path.join(output, 'apple-touch-icon.png') });
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
