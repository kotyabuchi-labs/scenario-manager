import { isNil } from 'ramda';

import { parseOklch } from './tagColor';

/**
 * TRPG システムの動的カラー（DB管理）。
 *
 * `scenario_systems.color` には基準色を OKLCH 文字列（同一トーンの 500 段。例: `oklch(0.674 0.103 245)`）で保存する。
 * タグ（`tagColor.ts`）と同じく明度を振って、サムネイルの淡い地と、システム名ラベルの濃い文字を導出する。
 * 適用は CSS 変数（`--system-tint` / `--system-text`）経由。スタイルは `@/styles/systemColor`。
 */

export type SystemColors = {
  /** 画像の無いサムネイルの地（淡い） */
  tint: string;
  /** システム名ラベルの文字（濃い） */
  text: string;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** 基準色から表示用の色を導出する。不正・未設定は null（スタイル側の既定色にフォールバック） */
export const deriveSystemColors = (
  value: string | null | undefined,
): SystemColors | null => {
  if (isNil(value) || value === '') return null;

  const parsed = parseOklch(value);
  if (isNil(parsed)) return null;

  const { c, h } = parsed;
  // 地: ごく淡いティント（高明度・低彩度）
  const tint = `oklch(0.94 ${clamp(c * 0.18, 0, 0.02).toFixed(3)} ${h})`;
  // 文字: 同色相の濃色
  const text = `oklch(0.45 ${clamp(c * 0.9, 0, 0.12).toFixed(3)} ${h})`;

  return { tint, text };
};

/** システムの色を CSS 変数として注入する style。色が無ければ undefined（既定色になる） */
export const systemColorStyle = (
  value: string | null | undefined,
): React.CSSProperties | undefined => {
  const colors = deriveSystemColors(value);
  if (isNil(colors)) return undefined;
  return {
    '--system-tint': colors.tint,
    '--system-text': colors.text,
  } as React.CSSProperties;
};
