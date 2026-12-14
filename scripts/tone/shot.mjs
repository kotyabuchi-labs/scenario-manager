// 起動中の Storybook の Story を、配色（tone.ts の TONES）ごとに撮る。
// 各配色の主色（--colors-accent-500）も出すので、配色の CSS が入っているかの確認にも使える。
//
// 使い方: node scripts/tone/shot.mjs <Story ID> <出力フォルダ> [配色...] [--width=1440]
//   例: node scripts/tone/shot.mjs "pages-home-ホーム--default" tmp/shots green blue creamNavy
//   配色を省くと green・blue・creamNavy を撮る。green は既定の配色（data-panda-theme なし）として撮る。

import { chromium } from '@playwright/test';

import { mkdirSync } from 'node:fs';
import path from 'node:path';

const STORYBOOK_URL = 'http://localhost:6006';
const DEFAULT_TONES = ['green', 'blue', 'creamNavy'];
const DEFAULT_WIDTH = 1440;
const HEIGHT = 900;
// Story の描画とフォントの読み込みを待つ時間
const RENDER_WAIT_MS = 3000;
// 配色を切り替えたあと、描き直しを待つ時間
const SWITCH_WAIT_MS = 400;

const args = process.argv.slice(2);
const widthArg = args.find((a) => a.startsWith('--width='));
const [id, outDir, ...tonesArg] = args.filter((a) => !a.startsWith('--'));
if (!id || !outDir) {
  console.error(
    '使い方: node scripts/tone/shot.mjs <Story ID> <出力フォルダ> [配色...] [--width=1440]',
  );
  process.exit(1);
}
const tones = tonesArg.length > 0 ? tonesArg : DEFAULT_TONES;
const width = widthArg
  ? Number(widthArg.slice('--width='.length))
  : DEFAULT_WIDTH;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width, height: HEIGHT } });
  await page.goto(
    `${STORYBOOK_URL}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`,
  );
  await page.waitForTimeout(RENDER_WAIT_MS);
  for (const tone of tones) {
    await page.evaluate((t) => {
      if (t === 'green') delete document.documentElement.dataset.pandaTheme;
      else document.documentElement.dataset.pandaTheme = t;
    }, tone);
    await page.waitForTimeout(SWITCH_WAIT_MS);
    const accent = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--colors-accent-500')
        .trim(),
    );
    const file = path.join(outDir, `${tone}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(
      `${tone}\t${accent || '(主色なし: 配色の CSS が入っていない)'}\t${file}`,
    );
  }
} finally {
  await browser.close();
}
