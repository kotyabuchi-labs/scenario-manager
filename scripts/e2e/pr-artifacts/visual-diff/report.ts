import { isNil } from 'ramda';

import { MAX_HEIGHT } from './capture';

import type { StoryEntry } from './affectedStories';
import type { Region } from './regions';
import type { Viewport } from './resolveViewport';

type ReportItem = {
  story: StoryEntry;
  viewport: Viewport;
  /** changed: 見た目が変わった / added: head にだけある / removed: 比較元にだけある / failed: 撮れなかった */
  status: 'changed' | 'added' | 'removed' | 'failed';
  diffRatio?: number | undefined;
  /** 画像の大きさ（画素）。changed は両方を左上でそろえて大きい方に広げた大きさ */
  width?: number | undefined;
  height?: number | undefined;
  /** 変わった箇所（changed のときだけ） */
  regions?: readonly Region[] | undefined;
  /** JPEG の data URI */
  baseImage?: string | undefined;
  headImage?: string | undefined;
  /** failed の理由 */
  reason?: string | undefined;
};

type ReportInput = {
  items: readonly ReportItem[];
  unchangedCount: number;
  /** 件数の上限を超えて撮らなかった Story */
  skipped: readonly StoryEntry[];
  /** 全件扱いにした理由のファイル */
  fullRun: string | null;
  headSha: string;
  baseSha: string;
  /** 1件の本文の上限（バイト）。超える分は続きのレポートに分ける */
  maxBytes: number;
};

const SHORT_SHA_LENGTH = 7;
const PERCENT = 100;
const RATIO_DIGITS = 2;
const POSITION_DIGITS = 3;
/** これより狭い画面の Story をスマホとして絞り込む。 */
const MOBILE_MAX_WIDTH = 767;
/** 最初に見せる境目の位置（比較元を見せる割合、%）。半々。 */
const INITIAL_POSITION = 50;

const STATUS_LABELS = {
  changed: '変化',
  added: '追加',
  removed: '削除',
  failed: '撮れなかった',
} as const;

const MODES = [
  ['curtain', 'カーテン'],
  ['split', '左右に並べる'],
  ['onion', '重ねる'],
] as const;

const PRESETS = [
  [PERCENT, '比較元だけ'],
  [INITIAL_POSITION, '半々'],
  [0, 'head だけ'],
] as const;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** PR から来る文字列（Story の名前・タイトル・パス）を、本文にも属性にも安全に埋め込む。 */
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? '');

const storyLabel = (story: StoryEntry) => `${story.title} / ${story.name}`;

// タブのプレビューは <script> を止めるが、属性に書いたハンドラー（oninput・onclick・onpointer*）は動く
// （2026-12-16 に実際のタブで確かめた。GitHub の見本 github/pr-artifacts-getting-started も同じ書き方）。
// 境目の位置は --pos（比較元を見せる割合）と --mix（0〜1）を .stage に書き込んで動かす。
/** 境目を v（0〜100 の整数）にして、スライダーと割合の表示をそろえる。前に `c`（.cmp）と `v` を用意する。 */
const SET_POSITION =
  "var s=c.querySelector('.stage');s.style.setProperty('--pos',v+'%');s.style.setProperty('--mix',v/100);" +
  "c.querySelector('.slider').value=v;c.querySelector('.share-base').textContent=v+'%';c.querySelector('.share-head').textContent=(100-v)+'%';";
const SLIDER_HANDLER = `var c=this.closest('.cmp'),v=+this.value;${SET_POSITION}`;
const presetHandler = (value: number) =>
  `var c=this.closest('.cmp'),v=${value};${SET_POSITION}`;
/** 画像の上をドラッグした位置に境目を動かす。 */
const DRAG_MOVE = `var c=this.closest('.cmp'),r=this.getBoundingClientRect(),v=Math.round(Math.max(0,Math.min(100,(event.clientX-r.left)/r.width*100)));${SET_POSITION}`;
const DRAG_START_HANDLER = `this.setPointerCapture(event.pointerId);${DRAG_MOVE}`;
const DRAG_MOVE_HANDLER = `if(this.hasPointerCapture(event.pointerId)){${DRAG_MOVE}}`;

// 見比べ方・画面の大きさ・ピンの切り替えはラジオボタンと :has() で行う。
// 画像は1組だけ埋め込み、表示の切り替えは同じ figure の並べ方を CSS で変える。
// 外部の資源を読まない単独の HTML なので、PandaCSS のトークンは使えない。色は :root の変数に集める。
const STYLE = `
:root { color-scheme: light dark; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans JP", sans-serif; font-size: 14px;
  --fg: light-dark(#1f2328, #e6edf3); --muted: light-dark(#59636e, #9198a1); --bg: light-dark(#ffffff, #0d1117);
  --card: light-dark(#f6f8fa, #151b23); --line: light-dark(#d1d9e0, #3d444d); --accent: light-dark(#0969da, #4493f8);
  --head: light-dark(#1a7f37, #3fb950); --removed: light-dark(#d1242f, #f85149); --warn: light-dark(#9a6700, #d29922);
  --pin: light-dark(#cf222e, #ff7b72); }
* { box-sizing: border-box; }
body { margin: 0 auto; padding: 16px; max-width: 1440px; line-height: 1.5; color: var(--fg); background: var(--bg); }
h1 { font-size: 1.3rem; margin: 0; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; }
.sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.revs { font-family: ui-monospace, Menlo, monospace; font-size: 12px; border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; }
.revs .b { color: var(--accent); } .revs .h { color: var(--head); }
.note { color: var(--muted); font-size: 12px; margin: 4px 0 0; }
.metrics { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0; padding: 0; list-style: none; }
.metrics li { border: 1px solid var(--line); border-radius: 6px; padding: 2px 8px; background: var(--card); font-size: 12px; }
.metrics b { font-variant-numeric: tabular-nums; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; background: var(--card); }
.seg label { padding: 3px 10px; cursor: pointer; font-size: 12.5px; color: var(--muted); }
.seg label + label { border-left: 1px solid var(--line); }
.seg label:has(input:checked) { background: var(--bg); color: var(--fg); font-weight: 600; box-shadow: inset 0 -2px 0 var(--accent); }
.seg label:has(input:focus-visible), .toggle:has(input:focus-visible), .preset:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.toggle { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; font-size: 12.5px; cursor: pointer; }
.toggle:has(input:checked) { border-color: var(--pin); color: var(--pin); }
.item { margin-top: 20px; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.item-head { padding: 10px 12px; background: var(--card); border-bottom: 1px solid var(--line); }
.item h2 { font-size: 1rem; margin: 0; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pill { font-size: 11px; font-weight: 600; border-radius: 999px; padding: 1px 8px; border: 1px solid currentColor; }
.pill-changed { color: var(--accent); } .pill-added { color: var(--head); } .pill-removed { color: var(--removed); } .pill-failed { color: var(--warn); }
.meta { color: var(--muted); font-size: 12px; margin: 2px 0 0; }
.cmp .bar { padding: 8px 12px; border-bottom: 1px solid var(--line); }
.presets { display: inline-flex; gap: 4px; }
.preset { color: var(--fg); border: 1px solid var(--line); border-radius: 6px; padding: 1px 8px; font-size: 12px; cursor: pointer; background: var(--bg); }
.preset:hover { border-color: var(--accent); }
.hint { color: var(--muted); font-size: 12px; }
.hint-split, .hint-onion { display: none; }
.cmp:has(.mode-split:checked) .hint-curtain, .cmp:has(.mode-onion:checked) .hint-curtain { display: none; }
.cmp:has(.mode-split:checked) .hint-split, .cmp:has(.mode-onion:checked) .hint-onion { display: inline; }
.cmp:has(.mode-split:checked) .slider-bar { display: none; }
.caption { display: flex; justify-content: space-between; gap: 8px; padding: 4px 12px; font-size: 12px; font-weight: 600; border-bottom: 1px solid var(--line); }
.caption .b { color: var(--accent); } .caption .h { color: var(--head); } .caption .size { color: var(--muted); font-weight: 400; font-family: ui-monospace, Menlo, monospace; }
.cmp:has(.mode-split:checked) .caption { display: none; }
.frame { margin: 0 auto; padding: 12px; }
.item[data-device="mobile"] .frame { max-width: 460px; }
.item[data-device="mobile"]:has(.mode-split:checked) .frame { max-width: 900px; }
.stage { --pos: 50%; --mix: 0.5; position: relative; display: grid; }
.cmp:not(:has(.mode-split:checked)) .stage { cursor: ew-resize; touch-action: pan-y; user-select: none; }
.layer img { -webkit-user-drag: none; }
.layer { grid-area: 1 / 1; margin: 0; position: relative; overflow: hidden; background: repeating-conic-gradient(var(--card) 0 25%, var(--bg) 0 50%) 0 0 / 16px 16px; border: 1px solid var(--line); }
.layer img { display: block; width: 100%; height: auto; }
.layer figcaption { display: none; }
.layer-base { z-index: 2; clip-path: inset(0 calc(100% - var(--pos)) 0 0); }
.layer-head { z-index: 1; }
.divider { grid-area: 1 / 1; position: relative; z-index: 3; pointer-events: none; }
.divider::before { content: ""; position: absolute; top: 0; bottom: 0; left: var(--pos); width: 2px; margin-left: -1px; background: var(--accent); box-shadow: 0 0 0 1px light-dark(#fff, #0d1117); }
.knob { position: absolute; top: min(50%, 240px); left: var(--pos); transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 999px; background: var(--bg); border: 2px solid var(--accent); color: var(--accent); display: grid; place-items: center; font-size: 12px; font-weight: 700; box-shadow: 0 2px 6px #0005; }
.slider-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 12px; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); }
.slider-bar strong { color: var(--fg); font-variant-numeric: tabular-nums; }
.slider { flex: 1 1 200px; min-width: 120px; accent-color: var(--accent); cursor: ew-resize; }
.cmp:has(.mode-onion:checked) .layer-base { clip-path: none; z-index: 1; }
.cmp:has(.mode-onion:checked) .layer-head { z-index: 2; opacity: calc(1 - var(--mix)); }
.cmp:has(.mode-onion:checked) .divider { display: none; }
.cmp:has(.mode-split:checked) .stage { grid-template-columns: 1fr 1fr; gap: 12px; align-items: start; }
.cmp:has(.mode-split:checked) .layer { grid-area: auto; clip-path: none; }
.cmp:has(.mode-split:checked) .layer figcaption { display: block; position: absolute; top: 6px; left: 6px; z-index: 2; font-size: 12px; font-weight: 600; background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 0 6px; }
.cmp:has(.mode-split:checked) .layer-base figcaption { color: var(--accent); }
.cmp:has(.mode-split:checked) .layer-head figcaption { color: var(--head); }
.cmp:has(.mode-split:checked) .divider { display: none; }
.pins { position: absolute; inset: 0; pointer-events: none; }
.pin { position: absolute; border: 2px dashed var(--pin); border-radius: 4px; background: color-mix(in srgb, var(--pin) 10%, transparent); }
.pin b { position: absolute; top: -11px; left: -11px; width: 20px; height: 20px; border-radius: 999px; background: var(--pin); color: #fff; font-size: 11px; display: grid; place-items: center; box-shadow: 0 1px 4px #0006; }
body:has(#pins:not(:checked)) .pins { display: none; }
.single { padding: 12px; }
.single .layer { max-width: 100%; }
.item[data-device="mobile"] .single .layer { max-width: 460px; margin: 0 auto; }
.reason { padding: 12px; margin: 0; }
.lists h2 { font-size: 1rem; margin: 24px 0 4px; }
body:has(#device-desktop:checked) .item[data-device="mobile"],
body:has(#device-mobile:checked) .item[data-device="desktop"] { display: none; }
`;

/** 埋め込む画像は撮影で作った JPEG・PNG の data URI だけを受け付ける。 */
const IMAGE_SOURCE_PATTERN = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]*$/;

const percent = (value: number, total: number) =>
  `${((value / total) * PERCENT).toFixed(POSITION_DIGITS)}%`;

const pinsLayer = (
  regions: readonly Region[],
  width: number,
  height: number,
) =>
  regions.length === 0
    ? ''
    : `<div class="pins" aria-hidden="true">${regions
        .map(
          (region, index) =>
            `<span class="pin" style="left:${percent(region.x, width)};top:${percent(region.y, height)};width:${percent(region.width, width)};height:${percent(region.height, height)}"><b>${index + 1}</b></span>`,
        )
        .join('')}</div>`;

/** 比較元・head の1枚。幅と高さを両方で同じにして、大きさをそろえる（短い方は下が空く）。 */
const layer = (
  kind: 'base' | 'head',
  item: ReportItem,
  image: string,
  pins: string,
) => {
  if (!IMAGE_SOURCE_PATTERN.test(image))
    throw new Error(`画像は data:image の URI にする: ${item.story.id}`);
  const caption = kind === 'base' ? '比較元' : 'head';
  const ratio =
    isNil(item.width) || isNil(item.height)
      ? ''
      : ` style="aspect-ratio:${item.width}/${item.height}"`;
  return `<figure class="layer layer-${kind}"${ratio}><figcaption>${caption}</figcaption><img src="${image}" loading="lazy" decoding="async" alt="${escapeHtml(`${storyLabel(item.story)}（${caption}）`)}">${pins}</figure>`;
};

const comparison = (
  item: ReportItem,
  index: number,
  baseImage: string,
  headImage: string,
) => {
  const modes = MODES.map(
    ([value, label], position) =>
      `<label><input class="sr mode-${value}" type="radio" name="mode-${index}" value="${value}"${position === 0 ? ' checked' : ''}>${label}</label>`,
  ).join('');
  const presets = PRESETS.map(
    ([value, label]) =>
      `<button type="button" class="preset" onclick="${escapeHtml(presetHandler(value))}">${label}</button>`,
  ).join('');
  const pins =
    isNil(item.width) || isNil(item.height)
      ? ''
      : pinsLayer(item.regions ?? [], item.width, item.height);
  const size =
    isNil(item.width) || isNil(item.height)
      ? ''
      : `${item.width}×${item.height}`;
  return `<div class="cmp">
<div class="bar"><span class="seg" role="radiogroup" aria-label="見比べ方（${escapeHtml(storyLabel(item.story))}）">${modes}</span><span class="hint hint-curtain">画像の上をドラッグするか、下のスライダーで境目を動かす。左が比較元、右が head</span><span class="hint hint-onion">下のスライダーで比較元と head の濃さを変える</span><span class="hint hint-split">左が比較元、右が head</span></div>
<div class="caption"><span class="b">● 比較元</span><span class="size">${size}</span><span class="h">head ●</span></div>
<div class="frame"><div class="stage" onpointerdown="${escapeHtml(DRAG_START_HANDLER)}" onpointermove="${escapeHtml(DRAG_MOVE_HANDLER)}">${layer('base', item, baseImage, pins)}${layer('head', item, headImage, pins)}<div class="divider" aria-hidden="true"><span class="knob">&lt;&gt;</span></div></div></div>
<div class="slider-bar"><span>比較元 <strong class="share-base">${INITIAL_POSITION}%</strong></span><input class="slider" type="range" min="0" max="${PERCENT}" value="${INITIAL_POSITION}" aria-label="比較元を見せる割合（${escapeHtml(storyLabel(item.story))}）" oninput="${escapeHtml(SLIDER_HANDLER)}"><span>head <strong class="share-head">${PERCENT - INITIAL_POSITION}%</strong></span><span class="presets">${presets}</span></div>
</div>`;
};

const renderItem = (item: ReportItem, index: number) => {
  const { story, viewport } = item;
  const device = viewport.width <= MOBILE_MAX_WIDTH ? 'mobile' : 'desktop';
  const details = [
    escapeHtml(viewport.label),
    isNil(item.diffRatio)
      ? null
      : `差 ${(item.diffRatio * PERCENT).toFixed(RATIO_DIGITS)}%`,
    isNil(item.regions) ? null : `変わった箇所 ${item.regions.length} か所`,
    escapeHtml(story.id),
  ].filter((detail) => !isNil(detail));
  const header = `<div class="item-head"><h2 id="title-${index}"><span class="pill pill-${item.status}">${STATUS_LABELS[item.status]}</span>${escapeHtml(storyLabel(story))}</h2><p class="meta">${details.join(' ・ ')}</p></div>`;
  const reason = isNil(item.reason)
    ? ''
    : `<p class="reason">理由: ${escapeHtml(item.reason)}</p>`;
  const single = (kind: 'base' | 'head', image: string) =>
    `<div class="single">${layer(kind, item, image, '')}</div>`;
  const body =
    !isNil(item.baseImage) && !isNil(item.headImage)
      ? comparison(item, index, item.baseImage, item.headImage)
      : !isNil(item.baseImage)
        ? single('base', item.baseImage)
        : !isNil(item.headImage)
          ? single('head', item.headImage)
          : '';
  return `<section class="item" data-device="${device}" aria-labelledby="title-${index}">${header}${reason}${body}</section>`;
};

const storyList = (title: string, stories: readonly StoryEntry[]) =>
  stories.length === 0
    ? ''
    : `<section class="lists"><h2>${escapeHtml(title)}（${stories.length} 件）</h2><ul>${stories.map((story) => `<li>${escapeHtml(storyLabel(story))}</li>`).join('')}</ul></section>`;

/** 分けたうちの何件目か（1 から数える）。 */
type Part = { number: number; count: number };

/** Artifacts タブでの名前。公開のジョブ（pr-visual-diff.yml）も同じ名前で載せる。 */
const partName = (number: number) =>
  number === 1 ? 'Visual Diff' : `Visual Diff ${number}`;

const renderDocument = (
  input: ReportInput,
  shown: readonly string[],
  omitted: readonly StoryEntry[],
  part: Part,
) => {
  const counts = Object.entries(STATUS_LABELS)
    .map(
      ([status, label]) =>
        `<li>${label}: <b>${input.items.filter((item) => item.status === status).length}</b> 件</li>`,
    )
    .join('');
  const fullRun = isNil(input.fullRun)
    ? ''
    : `<p>全画面に効く変更（<code>${escapeHtml(input.fullRun)}</code>）を含むため、変更に依存する Story ではなく、すべてのページの Story を対象にした。</p>`;
  const body =
    input.items.length === 0
      ? '<p>見た目が変わった Story はありません。</p>'
      : `<div class="bar"><span class="seg" role="radiogroup" aria-label="画面の大きさ"><label><input class="sr" type="radio" name="device" id="device-all" checked>すべて</label><label><input class="sr" type="radio" name="device" id="device-desktop">PC</label><label><input class="sr" type="radio" name="device" id="device-mobile">スマホ</label></span><label class="toggle"><input type="checkbox" id="pins" checked>変わった箇所を示す</label></div>${shown.join('')}`;
  const omittedCount =
    omitted.length > 0
      ? `<li>画像を省いた: <b>${omitted.length}</b> 件（1件だけで本文の上限を超える。末尾に一覧）</li>`
      : '';
  const partNote =
    part.count > 1
      ? `<p><b>${part.count} 件に分けたうちの ${part.number} 件目。</b>ほかは Artifacts タブの${Array.from(
          { length: part.count },
          (_, index) => index + 1,
        )
          .filter((number) => number !== part.number)
          .map((number) => `「${partName(number)}」`)
          .join('')}。下の件数は全体の合計。</p>`
      : '';
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${partName(part.number)}</title><style>${STYLE}</style></head><body><div class="top"><h1>${partName(part.number)}</h1><span class="revs"><span class="b">比較元 ${input.baseSha.slice(0, SHORT_SHA_LENGTH)}</span>（main との分岐点） ← <span class="h">head ${input.headSha.slice(0, SHORT_SHA_LENGTH)}</span></span></div><p class="note">各 Story は画面の幅で、ページの上から ${MAX_HEIGHT}px までを撮って比べる。番号の枠は変わった箇所。</p>${partNote}<ul class="metrics">${counts}<li>差なし: <b>${input.unchangedCount}</b> 件</li>${omittedCount}</ul>${fullRun}${body}${storyList('載せなかった Story（本文の上限）', omitted)}${storyList('撮らなかった Story（件数の上限）', input.skipped)}</body></html>`;
};

/** 件数の桁が増えても骨組みの見積もりを超えないよう、大きめの数で見積もる。 */
const ESTIMATE_PART: Part = { number: 99, count: 99 };

/**
 * 見比べの HTML を組み立てる。画像は data URI で埋め込み、外部の資源を読まない。
 * 1件の本文が上限を超えるときは、Story の順を保って続きの HTML に分ける。
 * その Story だけで上限を超えるものは画像を載せられないので、名前だけを一覧に回す。
 */
export const buildReport = (input: ReportInput): string[] => {
  const skeleton = Buffer.byteLength(
    renderDocument(
      input,
      [],
      input.items.map(({ story }) => story),
      ESTIMATE_PART,
    ),
  );
  const parts: string[][] = [[]];
  const omitted: StoryEntry[] = [];
  let used = skeleton;
  input.items.forEach((item, index) => {
    const chunk = renderItem(item, index);
    const size = Buffer.byteLength(chunk);
    if (skeleton + size > input.maxBytes) {
      omitted.push(item.story);
      return;
    }
    if (used + size > input.maxBytes) {
      parts.push([]);
      used = skeleton;
    }
    parts.at(-1)?.push(chunk);
    used += size;
  });
  return parts.map((shown, index) =>
    renderDocument(input, shown, omitted, {
      number: index + 1,
      count: parts.length,
    }),
  );
};

export type { ReportInput, ReportItem };
