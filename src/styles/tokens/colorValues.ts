/**
 * カラーパレットの生データ（OKLCH）
 *
 * ビルドツール非依存の純データ。`colors.ts`（PandaCSS の defineTokens）と
 * Storybook のカラー一覧ストーリーの**単一ソース**として共有する。
 *
 * 設計: 全ファミリーで同一の L/C ランプを共有し、色相(H)だけ変える同一トーン。
 * 詳細・ランプ値は colors.ts のヘッダコメントを参照。
 */
import {
  accentColorValues,
  dangerColorValues,
  mistColorValues,
  shadowColorValues,
  statusColorValues,
} from './tone';

export const colorValues = {
  white: { value: 'oklch(1 0 0)' },

  // Mist（淡い緑のニュートラル。背景・面・境界線・本文色の土台）
  // 値は `./tone.ts` の TONE（色相・彩度倍率・明度の持ち上げ）から生成する。調整は tone.ts で行う
  mist: mistColorValues,

  // Accent（深緑。主ボタン・選択中・チェック・スライダー。semantic の primary が参照）
  // 500〜700 が塗り、50〜300 が同じ色相の淡い段。値は `./tone.ts` の TONE.accent から生成する
  accent: accentColorValues,

  // Danger（エラー・削除の赤。主色と同じ明るさ。semantic の error が参照）
  // 値は `./tone.ts` の DANGER から生成する
  danger: dangerColorValues,

  // Status（状態のチップの地と文字。募集中・準備中・進行中・検討中・中止）
  // 値は `./tone.ts` の STATUS から生成する
  status: statusColorValues,

  // Gray（H=265・極小彩度の青みグレー）
  gray: {
    100: { value: 'oklch(0.935 0.006 265)' },
    500: { value: 'oklch(0.674 0.019 265)' },
  },

  // Red（H=20）
  red: {
    50: { value: 'oklch(0.965 0.018 20)' },
    100: { value: 'oklch(0.935 0.032 20)' },
    500: { value: 'oklch(0.674 0.103 20)' },
  },

  // Orange（H=62）
  orange: {
    200: { value: 'oklch(0.875 0.055 62)' },
    400: { value: 'oklch(0.740 0.092 62)' },
    500: { value: 'oklch(0.674 0.103 62)' },
  },

  // Blue（H=245）
  blue: {
    200: { value: 'oklch(0.875 0.055 245)' },
    500: { value: 'oklch(0.674 0.103 245)' },
  },

  // Info（H=255）
  info: {
    500: { value: 'oklch(0.674 0.103 255)' },
  },

  // Marker（画像の中で場所を示す線。どの配色の主色とも、エラーの赤とも見分けられるオレンジ。canvas に渡す値なので semantic を挟まず直接使い、縮めた画像でも見えるよう共通の彩度より強くする）
  marker: {
    500: { value: 'oklch(0.659 0.174 50)' },
  },

  // Purple（H=312）
  purple: {
    100: { value: 'oklch(0.935 0.032 312)' },
    500: { value: 'oklch(0.674 0.103 312)' },
    800: { value: 'oklch(0.400 0.064 312)' },
  },

  // Overlay（黒のアルファ）
  overlay: {
    5: { value: 'oklch(0 0 0 / 0.05)' },
    8: { value: 'oklch(0 0 0 / 0.08)' },
    10: { value: 'oklch(0 0 0 / 0.10)' },
    15: { value: 'oklch(0 0 0 / 0.15)' },
    20: { value: 'oklch(0 0 0 / 0.20)' },
    25: { value: 'oklch(0 0 0 / 0.25)' },
    40: { value: 'oklch(0 0 0 / 0.40)' },
  },

  // White overlay（白のアルファ。暗背景上のガラス/オーバーレイ）
  whiteA: {
    45: { value: 'oklch(1 0 0 / 0.45)' },
    50: { value: 'oklch(1 0 0 / 0.50)' },
    60: { value: 'oklch(1 0 0 / 0.60)' },
    85: { value: 'oklch(1 0 0 / 0.85)' },
  },

  // 外部サービスの公式の色。配色を切り替えても変えない
  discord: {
    500: { value: 'oklch(0.5742 0.2182 273.74)' },
  },

  // Shadow（影の色。accent25/30 は主ボタンの影、surface12/18 はカード・パネルの影）
  // 値は `./tone.ts` のトーンから生成し、配色を切り替えると一緒に変わる
  shadow: shadowColorValues,
} as const;
