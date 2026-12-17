const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');

const origin = 'https://main-branch.com';
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const fps = 12;
const frames = 72;
const parked = { x: 2, y: 2 };
const viewport = { width: 1120, height: 760 };

async function point(locator, x = 0.5, y = 0.5) {
  const box = await locator.boundingBox();
  assert(box, `Not visible: ${locator}`);
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

async function resetFocus(page, scrollY = 0) {
  await page.evaluate((y) => {
    document.activeElement.blur();
    window.scrollTo({ top: y, behavior: 'instant' });
  }, scrollY);
  await page.mouse.move(parked.x, parked.y);
}

const scenes = [
  {
    route: '/',
    name: 'home-rabbit-trails',
    async steps(page) {
      const card = page.locator('.toy[data-id="prayer-globe"]');
      const trigger = card.locator('.toy-trigger');
      const tidy = page.getByRole('button', { name: /A little tidier/ });
      await trigger.waitFor();
      await tidy.click();
      const board = await point(page.locator('#explore'), 0, 0);
      await resetFocus(page, board.y - 72);
      await page.waitForTimeout(300);
      const scrollY = await page.evaluate(() => window.scrollY);
      const face = await point(trigger);
      let grip;
      return {
        8: () => page.mouse.move(face.x, face.y),
        14: () => card.locator('.toy-action').waitFor(),
        28: () => resetFocus(page, scrollY),
        35: async () => {
          assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
          grip = await point(card.locator('.toy-top'), 0.2);
          await page.mouse.move(grip.x, grip.y);
          await page.mouse.down();
          assert.equal(await card.evaluate((element) => element.classList.contains('dragging')), true);
        },
        38: () => page.mouse.move(grip.x + 38, grip.y + 5),
        40: () => page.mouse.move(grip.x + 76, grip.y + 10),
        42: async () => {
          await page.mouse.move(grip.x + 114, grip.y + 15);
          await page.mouse.up();
        },
        55: () => tidy.click(),
        59: () => resetFocus(page, scrollY),
      };
    },
  },
  {
    route: '/prayer-globe/',
    name: 'prayer-globe-briefing',
    async steps(page) {
      const spin = page.getByRole('button', { name: 'Automatic rotation' });
      const reset = page.getByRole('button', { name: 'Reset view' });
      const nigeria = page.locator('#directory [data-place-link="nigeria"]');
      await reset.click();
      await resetFocus(page);
      await page.waitForTimeout(600);
      return {
        7: () => spin.click(),
        15: () => spin.click(),
        19: () => page.getByRole('button', { name: 'Zoom in', exact: true }).click(),
        27: () => nigeria.click(),
        33: () => page.locator('#nigeria-title').waitFor(),
        54: () => page.getByRole('button', { name: 'Close briefing and show all places' }).click(),
        57: () => reset.click(),
        60: () => resetFocus(page),
      };
    },
  },
  {
    route: '/church-history/',
    name: 'church-history-playback',
    async steps(page) {
      const controls = page.getByRole('group', { name: 'Timeline playback', includeHidden: true });
      const play = page.getByRole('button', { name: 'Play history' });
      const stop = controls.getByRole('button', { name: 'Stop', exact: true });
      // The strip hides once stopped, so the date is read from it while hidden too.
      const date = controls.getByRole('slider', { name: 'Playback date', includeHidden: true });
      // Play sits in the chart header; its strip (speed, scrub and Stop) shows only during playback.
      await play.click();
      await controls.getByRole('combobox', { name: 'Speed' }).selectOption('4');
      // Start from the same stopped state the viewer sees at the end of the loop.
      await stop.click();
      await controls.waitFor({ state: 'hidden' });
      await resetFocus(page);
      await page.waitForTimeout(600);
      const start = await date.inputValue();
      return {
        9: () => play.click(),
        26: async () => assert.notEqual(await date.inputValue(), start, 'The playback date did not advance'),
        55: () => stop.click(),
        59: () => resetFocus(page),
        66: async () => assert.equal(await date.inputValue(), start, 'Stop did not restore the starting date'),
      };
    },
  },
  {
    route: '/china-history/',
    name: 'china-history-chapters',
    async steps(page) {
      const selection = page.locator('#reading-selection');
      const later = page.getByRole('button', { name: 'Later chapter' });
      const earlier = page.getByRole('button', { name: 'Earlier chapter' });
      await selection.getByRole('heading', { name: "Xi'an stele erected" }).waitFor();
      return {
        10: () => later.click(),
        25: () => later.click(),
        30: () => page.getByRole('heading', { name: 'Encounter and restriction', exact: true }).waitFor(),
        45: () => earlier.click(),
        55: () => earlier.click(),
        59: async () => {
          await selection.getByRole('heading', { name: "Xi'an stele erected" }).waitFor();
          await resetFocus(page);
        },
      };
    },
  },
];

async function capture(browser, scene, directory) {
  const page = await browser.newPage({ viewport, colorScheme: 'light', reducedMotion: 'no-preference' });
  page.setDefaultTimeout(5000);
  try {
    const response = await page.goto(origin + scene.route, { waitUntil: 'load' });
    assert(response?.ok() && new URL(page.url()).origin === origin, `Public page unavailable: ${scene.route}`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      // Playwright screenshots omit the OS pointer. Draw a non-interactive ring at the real mouse coordinates.
      const cursor = document.createElement('div');
      cursor.style.cssText =
        'position:fixed;z-index:2147483647;width:16px;height:16px;border:2px solid #fff;' +
        'border-radius:100%;box-shadow:0 0 0 2px #203931;pointer-events:none;display:none;' +
        'transform:translate(-50%,-50%);box-sizing:border-box';
      document.body.append(cursor);
      window.addEventListener('pointermove', ({ clientX, clientY }) => {
        cursor.style.display = clientX > 4 || clientY > 4 ? 'block' : 'none';
        cursor.style.left = `${clientX}px`;
        cursor.style.top = `${clientY}px`;
      });
    });
    const steps = await scene.steps(page);
    for (let frame = 0; frame < frames; frame++) {
      const start = performance.now();
      await steps[frame]?.();
      await page.screenshot({ path: path.join(directory, `frame-${String(frame).padStart(3, '0')}.png`) });
      await delay(Math.max(0, 1000 / fps - (performance.now() - start)));
    }
  } finally {
    await page.close();
  }
}

function encode(directory, output) {
  execFileSync(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(directory, 'frame-%03d.png'),
      '-filter_complex_threads',
      '1',
      '-filter_complex',
      'scale=800:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:diff_mode=rectangle',
      '-loop',
      '0',
      output,
    ],
    { stdio: 'inherit' },
  );
}

async function main() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'main-branch-readme-'));
  try {
    const browser = await chromium.launch();
    try {
      for (const scene of scenes) {
        console.log(`Recording ${origin + scene.route}`);
        const sceneDir = path.join(directory, scene.name);
        await fs.mkdir(sceneDir);
        await capture(browser, scene, sceneDir);
        encode(sceneDir, path.join(directory, `${scene.name}.gif`));
      }
    } finally {
      await browser.close();
    }
    let total = 0;
    for (const { name } of scenes) {
      const { size } = await fs.stat(path.join(directory, `${name}.gif`));
      assert(size <= 5_000_000, `${name}.gif exceeds 5 MB (${size} bytes)`);
      total += size;
    }
    assert(total <= 15_000_000, `README GIFs exceed 15 MB (${total} bytes)`);
    for (const { name } of scenes) {
      await fs.copyFile(path.join(directory, `${name}.gif`), path.join(__dirname, `${name}.gif`));
    }
    console.log(`Saved ${scenes.length} GIFs (${total} bytes)`);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
