// モックの部品（*.part.html）から .dc.html を組み立てる
// 使い方: node gen.mjs <画面名> <出力先フォルダ> [部品フォルダ（既定: docs/designs/mocks/frost/parts）]
// 部品の書式: 1行目 `@@META {"title":..., "nav":"home", "guest":false, "h":1080}`、以降 `@@CSS` / `@@BODY` / `@@SCRIPT` の区切り
// nav: home / scenario / session / recruit / notice / me / feedback / settings / none

import { COPY_RULE, findCopyViolations } from './copy.mjs';
import { findFocusViolations } from './focus.mjs';

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , name, outDir, partsDirArg] = process.argv;
if (!name || !outDir) {
  console.error('usage: node gen.mjs <Name> <outDir> [partsDir]');
  process.exit(1);
}
const partsDir = resolve(partsDirArg ?? 'docs/designs/mocks/frost/parts');
const src = readFileSync(join(partsDir, `${name}.part.html`), 'utf8');
const focusViolations = findFocusViolations(src);
for (const { line, reason } of focusViolations)
  console.error(`${name}.part.html:${line} ${reason}`);
const copyViolations = findCopyViolations(src);
for (const { line, text } of copyViolations)
  console.error(`${name}.part.html:${line} 説明文「${text}」`);
if (copyViolations.length > 0) console.error(`\n${COPY_RULE}`);
if (focusViolations.length + copyViolations.length > 0) process.exit(1);
const metaLine = src.split('\n')[0].replace('@@META', '').trim();
const meta = JSON.parse(metaLine);
const section = (key) => {
  const m = src.match(
    new RegExp(`@@${key}\\n([\\s\\S]*?)(?=\\n@@[A-Z]+\\n|$)`),
  );
  return m ? m[1] : '';
};

const icon = {
  logo: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"></path><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"></path><path d="M9 8h6M9 11.5h4"></path>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"></path>',
  scenario:
    '<path d="m12 3 9 5-9 5-9-5z"></path><path d="m3 13 9 5 9-5"></path>',
  session:
    '<rect x="3.5" y="5" width="17" height="15" rx="2"></rect><path d="M3.5 10h17M8 3v4M16 3v4"></path>',
  recruit:
    '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z"></path><path d="M17 9a4 4 0 0 1 0 6"></path>',
  me: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path>',
  feedback:
    '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V16h-.5A1.5 1.5 0 0 1 4 14.5z"></path><path d="M8.5 9h7M8.5 12h4"></path>',
  settings:
    '<circle cx="12" cy="12" r="3.5"></circle><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"></path>',
};
const svg = (k) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[k]}</svg>`;
const item = (k, label, href) => {
  const on = meta.nav === k;
  const cur = on ? ' aria-current="page"' : '';
  const bg = on ? 'background: #e6ebe8; color: #151e18' : 'color: #303d34';
  return `    <a href="${href}" aria-label="${label}"${cur} style="width: 56px; height: 56px; border-radius: 18px; ${bg}; display: flex; align-items: center; justify-content: center">${svg(k)}</a>`;
};
// 未ログインでは「マイページ」を出さない（通知の入口はヘッダーのベルだけ）
const guest = meta.guest === true;
const nav = [
  '  <!-- SideMenu -->',
  '  <nav aria-label="メインメニュー" style="flex: 0 0 88px; box-sizing: border-box; padding: 14px 12px; border-radius: 30px; background: #f8faf9; box-shadow: 0 1px 0 #ffffff inset, 0 18px 40px rgba(74, 89, 78, 0.14); display: flex; flex-direction: column; align-items: center; gap: 10px">',
  `    <a href="Home.dc.html" aria-label="シナプレ管理くん ホーム" style="width: 64px; height: 64px; border-radius: 20px; background: {{accent}}; color: #ffffff; display: flex; align-items: center; justify-content: center; margin-bottom: 14px"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon.logo}</svg></a>`,
  item('home', 'ホーム', 'Home.dc.html'),
  item('scenario', 'シナリオ', 'MainGreen.dc.html'),
  item('session', 'セッション', 'SessionsMain.dc.html'),
  item('recruit', '募集', 'RecruitMain.dc.html'),
  ...(guest ? [] : [item('me', 'マイページ', 'UserDetail.dc.html')]),
  '    <div style="flex-grow: 1"></div>',
  item('feedback', 'フィードバック', 'FeedbackMain.dc.html'),
  ...(guest ? [] : [item('settings', 'アプリ設定', 'AppSettings.dc.html')]),
  '  </nav>',
].join('\n');

const h = meta.h ?? 1080;
const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${meta.title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Noto+Sans+JP:wght@400;500;700&amp;display=swap">
<style>
body{margin:0;background:#e3e8e5}
a{color:#303d34;text-decoration:none}a:hover{color:#151e18}
button,input,textarea,select{font:inherit;color:inherit}
button{cursor:pointer}
button:disabled{cursor:not-allowed}
:focus-visible{outline:2px solid #26593b;outline-offset:2px}

/* 面の明度差: パネル(暗め) < カード(明るめ) */
.panel{background:rgba(255,255,255,.2);box-shadow:0 0 0 1px rgba(255,255,255,.5) inset}
.surface{background:#fafbfa;border:1px solid transparent}

/* ホバー下線 */
.u{text-decoration:underline;text-decoration-color:transparent;text-decoration-thickness:1px;text-underline-offset:3px;transition:text-decoration-color 140ms ease}
.u-host:hover .u{text-decoration-color:#b7c0ba}
.u-host.on-dark:hover .u{text-decoration-color:rgba(255,255,255,.6)}

/* 行・切り替え */
.row{background:transparent;border:1px solid transparent;transition:background-color 140ms ease}
.row:hover{background:rgba(255,255,255,.45)}
.row[aria-current="page"],.row[aria-current="location"],.row[aria-pressed="true"]{background:#fafbfa;border-color:#dfe4e0}

/* 入力欄: 枠線なし・地を一段暗く。キーボード操作のフォーカスで縁取り */
.field{box-sizing:border-box;width:100%;border:1px solid transparent;background:rgba(21,30,24,.08);border-radius:14px;color:#151e18;transition:border-color 140ms ease,background-color 140ms ease}
.field:hover{background:rgba(21,30,24,.11)}
.field:focus-visible{outline:none;border-color:#26593b;background:#ffffff}
.field::placeholder{color:#545e57}
.field[aria-invalid="true"]{border-color:#812a37;background:#fbf4f5}

/* 選択肢 */
.opt{border:1px solid transparent;background:#f0f3f1;transition:background-color 140ms ease,border-color 140ms ease}
.opt:hover{background:#e8ece9}
.opt[aria-pressed="true"],.opt[aria-checked="true"]{background:#ffffff;border-color:#26593b}

/* 補助ボタン */
.ghost{background:#f3f6f4;border:1px solid transparent;transition:background-color 140ms ease,border-color 140ms ease}
.ghost:hover{background:#fafbfa;border-color:#dfe4e0}
.ghost:disabled{opacity:.55}
.ghost:disabled:hover{background:#f3f6f4;border-color:transparent}

/* 地の無いアイコンのボタン（ダイアログの閉じる） */
.iconbtn{border:0;background:transparent;transition:background-color 140ms ease}
.iconbtn:hover{background:#f0f3f1}

/* 危ない操作のボタン（拒否・削除・中止）。確認のダイアログで使う */
.danger{background:#812a37;color:#ffffff;border:1px solid transparent}

.toc a{display:block;padding:8px 12px;border-radius:12px;font-size:14px;color:#3f4942;transition:background-color 140ms ease}
.toc a:hover{background:rgba(255,255,255,.5)}
.toc a[aria-current="location"],.toc a[aria-current="location"]:hover{background:#fafbfa;color:#151e18;font-weight:600}

/* 一覧のカード（ホーム・セッション一覧・募集一覧と同じ） */
.card{background:#fafbfa;border:1px solid transparent;transition:background-color 140ms ease,border-color 140ms ease}
.card:hover{background:#ffffff}
.card:has(:focus-visible){border-color:#26593b}

/* 並べ替え・表示の切り替え（シナリオ・募集・フィードバック一覧と同じ） */
.seg{border:0;background:transparent;transition:background-color 140ms ease}
.seg:hover{background:rgba(255,255,255,.55)}
.seg[aria-pressed="true"]{background:#fafbfa;box-shadow:0 1px 3px rgba(74,89,78,.14)}

/* 年月で区切った一覧の行 */
.hrow{transition:background-color 140ms ease}
.hrow:hover{background:#ffffff}
.hlist>li{position:relative}
.hlist>li+li::before{content:"";position:absolute;left:6px;right:6px;top:-1px;border-top:1px solid #e6ebe8;pointer-events:none}
/* ヘッダーの簡易通知 */
.nbell>summary{list-style:none;transition:background-color 140ms ease}
.nbell>summary::-webkit-details-marker{display:none}
.nbell>summary:hover,.nbell[open]>summary{background:#ffffff}
.nrow{transition:background-color 140ms ease}
.nrow:hover{background:#ffffff}
.nbtn{background:#f3f6f4;border:1px solid transparent;transition:background-color 140ms ease,border-color 140ms ease}
.nbtn:hover{background:#fafbfa;border-color:#dfe4e0}
${section('CSS')}
</style>
</helmet>
<div style="position: relative; width: 1920px; height: ${h}px; overflow: hidden; box-sizing: border-box; padding: 24px; background: #e3e8e5; font-family: Inter, 'Noto Sans JP', sans-serif; color: #151e18; display: flex; gap: 24px; align-items: stretch">

${nav}

${section('BODY')}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"accent":{"editor":"color","default":"#26593b","options":["#26593b","#344e70","#313851"]},"$preview":{"width":1920,"height":${h}}}'>
${section('SCRIPT')}
</script>
</body>
</html>
`;
writeFileSync(join(outDir, `${name}.dc.html`), html);
console.log(`wrote ${name}.dc.html (${html.length} chars)`);
