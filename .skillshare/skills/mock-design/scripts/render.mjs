// キャンバスのボード（*.dc.html）を手元のブラウザで描き、PNG に書き出す
// 使い方: node render.mjs <project フォルダ> <出力フォルダ> [ボード名,ボード名…] [--viewport 幅x高さ] [--full]
//   project フォルダ: Artifact から保存した project/（canvas.json と *.dc.html がある所）
//   ボード名: 拡張子なし（例: Profile,UserDetail）。省略すると canvas.json の全ボード
//   --viewport: 既定は canvas.json のボードの w×h。スマホの幅で崩れ方を見るときなどに変える
//   --full: ボードの高さを超えた分も含めてページ全体を撮る
// ボードが読む ./support.js は、同じフォルダの render/support.js（キャンバスの実行環境の代わり）を返す。
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const viewportArg = flag('--viewport');
const fullIndex = args.indexOf('--full');
const isFull = fullIndex !== -1;
if (isFull) args.splice(fullIndex, 1);
const [projectArg, outArg, boardsArg] = args;
if (!projectArg || !outArg) {
  console.error(
    'usage: node render.mjs <projectDir> <outDir> [Board,Board…] [--viewport WxH] [--full]',
  );
  process.exit(1);
}

const projectDir = resolve(projectArg);
const outDir = resolve(outArg);
const supportPath = join(
  dirname(fileURLToPath(import.meta.url)),
  'render',
  'support.js',
);
const canvas = JSON.parse(
  readFileSync(join(projectDir, 'canvas.json'), 'utf8'),
);
const boards = canvas.boards ?? {};
const names = boardsArg
  ? boardsArg
      .split(',')
      .map((n) => (n.endsWith('.dc.html') ? n : `${n}.dc.html`))
  : Object.keys(boards);
mkdirSync(outDir, { recursive: true });

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.endsWith('/support.js')
    ? supportPath
    : resolve(projectDir, `.${path}`);
  // project フォルダの外は返さない
  if (file !== supportPath && !file.startsWith(projectDir + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'content-type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8`,
  });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const { port } = server.address();

const browser = await chromium.launch();
let failed = 0;
try {
  for (const name of names) {
    const box = boards[name] ?? { w: 1920, h: 1080 };
    const [w, h] = viewportArg
      ? viewportArg.split('x').map(Number)
      : [box.w, box.h];
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/${encodeURIComponent(name)}`);
    await page.waitForFunction(
      () =>
        document.documentElement.hasAttribute('data-dc-ready') ||
        document.documentElement.hasAttribute('data-dc-error'),
      null,
      { timeout: 15000 },
    );
    // Web フォントの読み込みを待つ（読めなくても撮る）
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    const file = join(
      outDir,
      `${name.replace('.dc.html', '')}${viewportArg ? `-${w}` : ''}.png`,
    );
    await page.screenshot({ path: file, fullPage: isFull });
    const scrollHeight = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    if (errors.length > 0) failed += 1;
    console.log(
      `${errors.length > 0 ? 'NG' : 'OK'} ${name} ${w}x${h}${scrollHeight > h ? `（中身の高さ ${scrollHeight}）` : ''} -> ${file}`,
    );
    for (const e of errors) console.log(`   ${e}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
process.exit(failed > 0 ? 1 : 0);
