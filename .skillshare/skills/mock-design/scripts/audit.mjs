// 全ボードから「同じ意味の表示」の書き方を抜き出して並べる。ずれは同じ観点の行どうしを見比べて見つける。
// 使い方: node audit.mjs <観点|all> <ボードのフォルダ（project/）>
// 観点: menu header h1 h2 panel primary ghost count avatar status system role time date focus copy
// focus と copy は決まりに反する行だけを出し、1件でもあれば終了コードを 1 にする。

import { COPY_RULE, findCopyViolations } from './copy.mjs';
import { findFocusViolations } from './focus.mjs';

import fs from 'node:fs';
import path from 'node:path';

const ALL = [
  'menu',
  'header',
  'h1',
  'h2',
  'panel',
  'primary',
  'ghost',
  'count',
  'avatar',
  'status',
  'system',
  'role',
  'time',
  'date',
  'focus',
  'copy',
];
const [, , whatArg, dirArg] = process.argv;
if (!whatArg || !dirArg) {
  console.error(`usage: node audit.mjs <${ALL.join('|')}|all> <projectDir>`);
  process.exit(1);
}
const dir = path.resolve(dirArg) + path.sep;
// 旧案のボード（淡い緑以前）は対象にしない
const OLD = ['Main.dc.html', 'MainFlat.dc.html', 'Detail.dc.html'];
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.dc.html') && !OLD.includes(f));
let hasCopyViolation = false;
for (const what of whatArg === 'all' ? ALL : [whatArg]) {
  if (whatArg === 'all') console.log(`\n##### ${what}`);
  for (const f of files) {
    const s = fs.readFileSync(dir + f, 'utf8');
    const name = f.replace('.dc.html', '');
    if (what === 'menu') {
      const nav =
        s.match(/<nav aria-label="メインメニュー"[\s\S]*?<\/nav>/)?.[0] ?? '';
      const items = [
        ...nav.matchAll(/<a [^>]*aria-label="([^"]+)"([^>]*)>/g),
      ].map((m) => m[1] + (/aria-current/.test(m[2]) ? '*' : ''));
      console.log(name.padEnd(22), items.join(' '));
    }
    if (what === 'header') {
      const h = s.match(
        /<header style="display: flex; align-items: center; gap: 16px[\s\S]*?<\/header>/,
      )?.[0];
      if (!h) {
        const h1 = s.match(/<h1[^>]*>[^<]*/)?.[0];
        console.log(name.padEnd(22), 'NO STD HEADER |', h1?.slice(0, 160));
        continue;
      }
      const t = h.match(/<(p|h1)[^>]*style="([^"]*)"[^>]*>([^<]*)/);
      const btns = [...h.matchAll(/<span class="u">([^<]*)<\/span>/g)].map(
        (m) => m[1],
      );
      console.log(
        name.padEnd(22),
        t?.[1],
        t?.[3],
        '|',
        t?.[2].replace(/margin: 0; /, ''),
        '| btn:',
        btns.join(','),
        '| avatar:',
        /ログイン中のユーザー/.test(h),
      );
    }
    if (what === 'h1') {
      for (const m of s.matchAll(/<h1[^>]*style="([^"]*)"[^>]*>([^<]{0,30})/g))
        console.log(name.padEnd(22), m[2].padEnd(20), m[1]);
    }
    if (what === 'status') {
      const words = [
        '募集中',
        '準備中',
        '進行中',
        '完了',
        '中止',
        '終了',
        '承認待ち',
        '承認済み',
        '拒否',
        '対応中',
        '検討中',
        '対応済み',
        '未対応',
        '受付中',
        '見送り',
        '申請中',
      ];
      const seen = new Set();
      for (const w of words) {
        for (const m of s.matchAll(
          new RegExp(`['"]?${w}['"]?[^\n]{0,160}`, 'g'),
        )) {
          const bg = m[0].match(
            /(?:Bg|bg|background)['"]?:\s*['"]?(#[0-9a-f]{6})/i,
          )?.[1];
          const fg = m[0].match(
            /(?:Fg|fg|color)['"]?:\s*['"]?(#[0-9a-f]{6})/i,
          )?.[1];
          if (bg || fg) {
            const k = `${w} ${bg} ${fg}`;
            if (!seen.has(k)) {
              seen.add(k);
              console.log(name.padEnd(22), k);
            }
          }
        }
      }
    }
    if (what === 'system') {
      const seen = new Set();
      for (const m of s.matchAll(
        /(クトゥルフ神話TRPG|エモクロアTRPG|マーダーミステリー|シノビガミ|ダブルクロス[^'"<]*|ソード・ワールド[^'"<]*)['"]?[^\n]{0,120}/g,
      )) {
        const tint = m[0].match(
          /(?:tint|bg|color|background)['"]?:\s*['"]?(#[0-9a-f]{6})/i,
        )?.[1];
        if (tint) {
          const k = `${m[1]} ${tint}`;
          if (!seen.has(k)) {
            seen.add(k);
            console.log(name.padEnd(22), k);
          }
        }
      }
      for (const m of s.matchAll(
        /background: (#[0-9a-f]{6})[^>]*>(クトゥルフ神話TRPG|エモクロアTRPG|マーダーミステリー|シノビガミ|ダブルクロス)/g,
      ))
        console.log(name.padEnd(22), 'inline', m[2], m[1]);
    }
    if (what === 'time') {
      const seen = new Set();
      for (const m of s.matchAll(
        /\d{1,2}:\d{2}\s*[〜~–\-ー]\s*(\d{1,2}:\d{2})?|約\d+時間|\d+時間/g,
      )) {
        const k = m[0].replace(/\d/g, '9');
        if (!seen.has(k)) {
          seen.add(k);
        }
      }
      console.log(name.padEnd(22), [...seen].join('  '));
    }
    if (what === 'date') {
      const seen = new Set();
      for (const m of s.matchAll(
        /(\d{4}年)?\d{1,2}月\d{1,2}日(\s*[（(][月火水木金土日][）)])?|\d{4}\/\d{1,2}\/\d{1,2}|\d{1,2}\/\d{1,2}(\s*[（(][月火水木金土日][）)])?|\d+[日時分]前|昨日/g,
      ))
        seen.add(m[0].replace(/\d/g, '9'));
      console.log(name.padEnd(22), [...seen].join('  '));
    }
    if (what === 'avatar') {
      const seen = new Set();
      for (const m of s.matchAll(
        /style="(width: (\d+)px; height: \2px;[^"]*border-radius: 50%[^"]*)"/g,
      ))
        seen.add(m[1].replace(/flex[^;]*; /, '').slice(0, 150));
      for (const x of seen) console.log(name.padEnd(22), x);
    }
    if (what === 'count') {
      const seen = new Set();
      for (const m of s.matchAll(
        /style="(padding: [^"]*border-radius: [^"]*background: #e5eae7; font-size: 1[34]px; font-weight: 600[^"]*)"/g,
      ))
        seen.add(m[1]);
      for (const x of seen) console.log(name.padEnd(22), x);
    }
    if (what === 'panel') {
      for (const m of s.matchAll(
        /<(aside|main|nav|section|div)([^>]*)class="panel"([^>]*)style="([^"]*)"/g,
      )) {
        const st = m[4];
        const w = st.match(/flex: ([^;]*)/)?.[1];
        const p = st.match(/padding: ([^;]*)/)?.[1];
        const r = st.match(/border-radius: ([^;]*)/)?.[1];
        console.log(
          name.padEnd(22),
          m[1].padEnd(6),
          'flex:',
          w,
          '| pad:',
          p,
          '| r:',
          r,
        );
      }
    }
    if (what === 'h2') {
      const seen = new Set();
      for (const m of s.matchAll(/<h2[^>]*style="([^"]*)"/g)) {
        const fs_ = m[1].match(/font-size: (\d+)px/)?.[1];
        const fw = m[1].match(/font-weight: (\d+)/)?.[1];
        seen.add(`${fs_}/${fw}`);
      }
      console.log(name.padEnd(22), [...seen].join(' '));
    }
    if (what === 'primary') {
      const seen = new Set();
      for (const m of s.matchAll(
        /style="([^"]*height: (\d+)px;[^"]*background: \{\{accent\}\}[^"]*)"/g,
      )) {
        const st = m[1];
        seen.add(
          `h${m[2]} r${st.match(/border-radius: (\d+)/)?.[1]} fs${st.match(/font-size: (\d+)/)?.[1]} pad${st.match(/padding: ([^;]*)/)?.[1]}`,
        );
      }
      console.log(name.padEnd(22), [...seen].join(' | '));
    }
    if (what === 'ghost') {
      const seen = new Set();
      for (const m of s.matchAll(/class="ghost[^"]*"[^>]*style="([^"]*)"/g)) {
        const st = m[1];
        seen.add(
          `h${st.match(/height: (\d+)/)?.[1]} r${st.match(/border-radius: (\d+)/)?.[1]} fs${st.match(/font-size: (\d+)/)?.[1]}`,
        );
      }
      console.log(name.padEnd(22), [...seen].join(' | '));
    }
    if (what === 'focus') {
      for (const { line, reason } of findFocusViolations(s)) {
        console.log(name.padEnd(22), `${line}行目`, reason);
        process.exitCode = 1;
      }
    }
    if (what === 'copy') {
      for (const { line, text } of findCopyViolations(s)) {
        console.log(name.padEnd(22), `${line}行目`, `説明文「${text}」`);
        hasCopyViolation = true;
        process.exitCode = 1;
      }
    }
    if (what === 'role') {
      const seen = new Set();
      for (const m of s.matchAll(
        /(主催・GM|主催|GM|PL|観戦|見学|KP|プレイヤー|ゲームマスター)['"]/g,
      ))
        seen.add(m[1]);
      console.log(name.padEnd(22), [...seen].join(' '));
    }
  }
}
if (hasCopyViolation) console.log(`\n${COPY_RULE}`);
