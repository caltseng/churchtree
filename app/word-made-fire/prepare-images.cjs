// Run through the provisioned checks environment after changing source artwork.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'static/assets/word-made-fire/optimized');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL });
  try {
    const page = await browser.newPage();
    async function convert(file, width, type = 'image/webp', quality = 0.8, layers = false) {
      const source = fs.readFileSync(path.join(root, 'static', file));
      const result = await page.evaluate(
        async ({ url, width, type, quality, layers }) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          function canvas(w, h) {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            return c;
          }
          const scaled = canvas(width, Math.round((width * image.height) / image.width));
          const paint = scaled.getContext('2d');
          paint.imageSmoothingQuality = 'high';
          paint.drawImage(image, 0, 0, scaled.width, scaled.height);
          const images = { poster: scaled.toDataURL(type, quality) };
          if (!layers) return images;
          // Segment once at source resolution, never on the public page.
          const original = canvas(1280, 1280);
          const ctx = original.getContext('2d');
          ctx.drawImage(image, 0, 0, 1280, 1280);
          paint.clearRect(0, 0, width, width);
          paint.drawImage(original, 0, 0, width, width);
          // PNG poster for favicons and link previews; WebP for on-page drawing.
          images.poster = scaled.toDataURL('image/png');
          images.mark = scaled.toDataURL(type, quality);
          const source = ctx.getImageData(0, 0, 1280, 1280);
          const data = source.data,
            count = 1280 * 1280;
          const labels = new Int32Array(count),
            components = [];
          const orange = (p) => data[p * 4] > 45 && data[p * 4] > data[p * 4 + 1] * 1.35;
          for (let p = 0; p < count; p++) {
            if (labels[p] || !orange(p)) continue;
            const component = [p],
              label = components.length + 1;
            labels[p] = label;
            for (let i = 0; i < component.length; i++) {
              const q = component[i],
                x = q % 1280;
              for (const n of [x ? q - 1 : -1, x < 1279 ? q + 1 : -1, q - 1280, q + 1280]) {
                if (n >= 0 && n < count && !labels[n] && orange(n)) {
                  labels[n] = label;
                  component.push(n);
                }
              }
            }
            components.push(component);
          }
          const large = components.filter((c) => c.length > 1000).sort((a, b) => b.length - a.length);
          if (large.length !== 5) throw Error('Expected original flame and four waves');
          const base = new ImageData(new Uint8ClampedArray(data), 1280, 1280);
          const metadata = large.slice(1).map((pixels, index) => {
            const mask = new Set();
            let minX = 1280,
              minY = 1280,
              maxX = 0,
              maxY = 0;
            for (const p of pixels) {
              const x = p % 1280,
                y = Math.floor(p / 1280);
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              minY = Math.min(minY, y);
              maxY = Math.max(maxY, y);
              for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++) {
                  if (x + dx >= 0 && x + dx < 1280 && y + dy >= 0 && y + dy < 1280) mask.add(p + dy * 1280 + dx);
                }
            }
            const layer = canvas(1280, 1280),
              layerPixels = new ImageData(1280, 1280);
            for (const p of mask) {
              layerPixels.data.set(data.subarray(p * 4, p * 4 + 4), p * 4);
              base.data[p * 4] = base.data[p * 4 + 1] = base.data[p * 4 + 2] = 0;
            }
            layer.getContext('2d').putImageData(layerPixels, 0, 0);
            const small = canvas(width, width);
            small.getContext('2d').imageSmoothingQuality = 'high';
            small.getContext('2d').drawImage(layer, 0, 0, width, width);
            images['wave-' + index] = small.toDataURL(type, quality);
            return { sign: (minX + maxX) / 2 < 640 ? -1 : 1, bounds: [minX, minY, maxX, maxY] };
          });
          ctx.putImageData(base, 0, 0);
          paint.clearRect(0, 0, width, width);
          paint.drawImage(original, 0, 0, width, width);
          images.base = scaled.toDataURL(type, quality);
          return { images, metadata };
        },
        {
          url: 'data:' + (file.endsWith('.png') ? 'image/png' : 'image/jpeg') + ';base64,' + source.toString('base64'),
          width,
          type,
          quality,
          layers,
        },
      );
      function save(name, url) {
        const bytes = Buffer.from(url.split(',')[1], 'base64');
        fs.writeFileSync(path.join(output, name), bytes);
        return {
          file: 'assets/word-made-fire/optimized/' + name,
          sha256: digest(bytes),
          bytes: bytes.length,
          source: file,
          sourceSha256: digest(source),
        };
      }
      if (layers)
        return {
          metadata: result.metadata,
          files: Object.fromEntries(
            Object.entries(result.images).map(([key, url]) => [
              key,
              save(key + (url.startsWith('data:image/png') ? '.png' : '.webp'), url),
            ]),
          ),
        };
      return save(path.basename(file).replace(/\.[^.]+$/, type === 'image/png' ? '.png' : '.webp'), result.poster);
    }
    const logo = await convert('assets/brand/word-made-fire.png', 256, 'image/webp', 0.9, true);
    const background = await convert('assets/brand/warm-pages.png', 1440);
    const covers = {};
    for (const song of require('./data.cjs').songs) {
      if (song.artwork) covers[song.id] = await convert('assets/word-made-fire/' + song.id + '.jpeg', 256);
    }
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({ logo, background, covers }, null, 2) + '\n');
    console.log('Prepared original logo layers, background and distinct song thumbnails.');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
