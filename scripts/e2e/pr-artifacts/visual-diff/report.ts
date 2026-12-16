import { isNil } from 'ramda';

import { MAX_HEIGHT } from './capture';

import type { StoryEntry } from './affectedStories';
import type { Viewport } from './resolveViewport';

type ReportItem = {
  story: StoryEntry;
  viewport: Viewport;
  /** changed: 見た目が変わった / added: head にだけある / removed: 比較元にだけある / failed: 撮れなかった */
  status: 'changed' | 'added' | 'removed' | 'failed';
  diffRatio?: number | undefined;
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
  /** 本文の上限（バイト）。超える分は画像を載せない */
  maxBytes: number;
};

const SHORT_SHA_LENGTH = 7;
const PERCENT = 100;
const RATIO_DIGITS = 2;
/** これより狭い画面の Story をスマホとして絞り込む。 */
const MOBILE_MAX_WIDTH = 767;

const STATUS_LABELS = {
  changed: '変化',
  added: '追加',
  removed: '削除',
  failed: '撮れなかった',
} as const;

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

// JavaScript はタブのプレビューで動かないため、切り替えはラジオボタンと :has() だけで行う。
// 重ねる表示は、同じ画像を2枚重ね、上の比較元の枠を resize: horizontal で引き伸ばして見比べる
// （画像を2度埋め込まないよう、並べる表示と同じ figure を CSS で重ねる）。
// 外部の資源を読まない単独の HTML なので、PandaCSS のトークンは使えない。色は :root の変数に集める。
const STYLE = `
:root { color-scheme: light dark; font-family: system-ui, sans-serif; --line: #8884; --muted: #666; --accent: #e0a; }
body { margin: 0 auto; padding: 16px; max-width: 1400px; line-height: 1.5; }
h1 { font-size: 1.4rem; }
.summary { display: flex; flex-wrap: wrap; gap: 8px 24px; padding: 0; list-style: none; }
fieldset { border: 1px solid var(--line); border-radius: 6px; margin: 8px 0; padding: 4px 12px; }
legend { font-weight: bold; }
label { margin-right: 16px; white-space: nowrap; }
.item { border-top: 1px solid var(--line); padding: 16px 0; }
.item h2 { font-size: 1.05rem; margin: 0 0 4px; }
.meta { color: var(--muted); font-size: 0.85rem; margin: 0 0 8px; }
.panes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 12px; align-items: start; container-type: inline-size; }
.pane { margin: 0; }
.pane figcaption { font-weight: bold; margin-bottom: 4px; }
.pane img { display: block; max-width: 100%; border: 1px solid var(--line); }
.overlay-note { display: none; }
.item:has(input[value="base"]:checked) .pane-head,
.item:has(input[value="head"]:checked) .pane-base { display: none; }
.item:has(input[value="overlay"]:checked) .overlay-note { display: block; }
.item:has(input[value="overlay"]:checked) .panes { grid-template-columns: 1fr; }
.item:has(input[value="overlay"]:checked) .pane { grid-area: 1 / 1; }
.item:has(input[value="overlay"]:checked) .pane figcaption { display: none; }
.item:has(input[value="overlay"]:checked) .pane img { width: 100cqw; max-width: none; }
.item:has(input[value="overlay"]:checked) .pane-base { z-index: 1; width: 50%; min-width: 24px; max-width: 100%; overflow: hidden; resize: horizontal; border-right: 3px solid var(--accent); }
@media (hover: none) { .view-overlay { display: none; } }
body:has(#device-desktop:checked) .item[data-device="mobile"],
body:has(#device-mobile:checked) .item[data-device="desktop"] { display: none; }
`;

/** 埋め込む画像は撮影で作った JPEG・PNG の data URI だけを受け付ける。 */
const IMAGE_SOURCE_PATTERN = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]*$/;

const figure = (kind: 'base' | 'head', story: StoryEntry, image: string) => {
  if (!IMAGE_SOURCE_PATTERN.test(image))
    throw new Error(`画像は data:image の URI にする: ${story.id}`);
  const caption = kind === 'base' ? '比較元' : 'head';
  return `<figure class="pane pane-${kind}"><figcaption>${caption}</figcaption><img src="${image}" loading="lazy" decoding="async" alt="${escapeHtml(`${storyLabel(story)}（${caption}）`)}"></figure>`;
};

const viewSwitcher = (index: number) => {
  const options = [
    ['side', '並べる'],
    ['base', '比較元'],
    ['head', 'head'],
    ['overlay', '重ねる'],
  ] as const;
  const radios = options
    .map(
      ([value, label], position) =>
        `<label class="view-${value}"><input type="radio" name="view-${index}" value="${value}"${position === 0 ? ' checked' : ''}> ${label}</label>`,
    )
    .join('');
  return `<fieldset aria-labelledby="legend-${index} title-${index}"><legend id="legend-${index}">表示</legend>${radios}</fieldset><p class="meta overlay-note">重ねる: 左が比較元、右が head。比較元の枠の右下の角をドラッグして境目を動かす（キーボードでは「並べる」で見比べる）。</p>`;
};

const renderItem = (item: ReportItem, index: number) => {
  const { story, viewport } = item;
  const device = viewport.width <= MOBILE_MAX_WIDTH ? 'mobile' : 'desktop';
  const ratio = isNil(item.diffRatio)
    ? ''
    : ` ・ 差 ${(item.diffRatio * PERCENT).toFixed(RATIO_DIGITS)}%`;
  const header = `<h2 id="title-${index}">[${STATUS_LABELS[item.status]}] ${escapeHtml(storyLabel(story))}</h2><p class="meta">${escapeHtml(viewport.label)}${ratio} ・ ${escapeHtml(story.id)}</p>`;
  const reason = isNil(item.reason)
    ? ''
    : `<p>理由: ${escapeHtml(item.reason)}</p>`;
  const both = !isNil(item.baseImage) && !isNil(item.headImage);
  const panes = [
    isNil(item.baseImage) ? '' : figure('base', story, item.baseImage),
    isNil(item.headImage) ? '' : figure('head', story, item.headImage),
  ].join('');
  return `<section class="item" data-device="${device}">${header}${reason}${both ? viewSwitcher(index) : ''}<div class="panes">${panes}</div></section>`;
};

const storyList = (title: string, stories: readonly StoryEntry[]) =>
  stories.length === 0
    ? ''
    : `<section><h2>${escapeHtml(title)}（${stories.length} 件）</h2><ul>${stories.map((story) => `<li>${escapeHtml(storyLabel(story))}</li>`).join('')}</ul></section>`;

const renderDocument = (
  input: ReportInput,
  shown: readonly string[],
  omitted: readonly StoryEntry[],
) => {
  const counts = Object.entries(STATUS_LABELS)
    .map(
      ([status, label]) =>
        `<li>${label}: ${input.items.filter((item) => item.status === status).length} 件</li>`,
    )
    .join('');
  const fullRun = isNil(input.fullRun)
    ? ''
    : `<p>全画面に効く変更（<code>${escapeHtml(input.fullRun)}</code>）を含むため、変更に依存する Story ではなく、すべてのページの Story を対象にした。</p>`;
  const body =
    input.items.length === 0
      ? '<p>見た目が変わった Story はありません。</p>'
      : `<fieldset><legend>画面の大きさ</legend><label><input type="radio" name="device" id="device-all" checked> すべて</label><label><input type="radio" name="device" id="device-desktop"> PC</label><label><input type="radio" name="device" id="device-mobile"> スマホ</label></fieldset>${shown.join('')}`;
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>Visual Diff</title><style>${STYLE}</style></head><body><h1>Visual Diff</h1><p>比較元 <code>${input.baseSha.slice(0, SHORT_SHA_LENGTH)}</code>（main との分岐点） → head <code>${input.headSha.slice(0, SHORT_SHA_LENGTH)}</code></p><ul class="summary">${counts}<li>差なし: ${input.unchangedCount} 件</li>${omitted.length > 0 ? `<li>画像を省いた: ${omitted.length} 件（本文の上限。末尾に一覧）</li>` : ''}</ul><p class="meta">各 Story は画面の幅で、ページの上から ${MAX_HEIGHT}px までを撮って比べる。</p>${fullRun}${body}${storyList('載せなかった Story（本文の上限）', omitted)}${storyList('撮らなかった Story（件数の上限）', input.skipped)}</body></html>`;
};

/**
 * 見比べの HTML を組み立てる。画像は data URI で埋め込み、外部の資源を読まない。
 * 本文が上限を超えるときは、入らない Story の画像を載せずに名前だけを一覧に回す。
 */
export const buildReport = (input: ReportInput): string => {
  const chunks = input.items.map(renderItem);
  // すべてを一覧に回したときの骨組みの大きさを見積もり、入る分だけ画像を載せる。
  let used = Buffer.byteLength(
    renderDocument(
      input,
      [],
      input.items.map(({ story }) => story),
    ),
  );
  const shown: string[] = [];
  const omitted: StoryEntry[] = [];
  input.items.forEach((item, index) => {
    const size = Buffer.byteLength(chunks[index] ?? '');
    // 大きな項目が入らなくても、後ろの小さな項目（撮れなかった Story など）は入る分だけ載せる。
    if (used + size <= input.maxBytes) {
      shown.push(chunks[index] ?? '');
      used += size;
    } else omitted.push(item.story);
  });
  return renderDocument(input, shown, omitted);
};

export type { ReportInput, ReportItem };
