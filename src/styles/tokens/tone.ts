/**
 * 画面全体のトーン（ニュートラル＋アクセント）の調整値
 *
 * 背景・面・境界線・本文色などの「ニュートラル」は、ここの値から OKLCH で生成する。
 * 見た目を調整したいときは **このファイルの `TONES` だけ** を変えればよい
 * （`colorValues.ts` の `mist` / `accent` と、それを参照する semantic トークンに自動で反映される）。
 *
 * - `hue`          : ニュートラルの色相。155 = 淡い緑。240 前後にすると青灰になる
 * - `lineHue` / `textHue`: 境界線（段階 200〜450）と文字（600〜900）だけ色相を変えるときの値。省くと `hue`
 * - `chromaScale`  : ニュートラルの彩度の倍率。緑は青より色を強く感じるため 0.5 に下げている
 * - `lightLift`    : 明るい色（明度 `liftFrom` 以上）を白へ寄せる割合。0.2 = 白との差を2割詰める
 * - `liftFrom`     : `lightLift` を効かせる明度の下限。文字色（暗い色）の明度は変えない
 * - `accent`       : 主ボタン・選択中・チェック・スライダーの色。彩度倍率の影響は受けない
 *
 * `green` が既定のトーン。既定以外は `<html data-panda-theme="<名前>">` のときだけ切り替える
 * （`toneThemes`）。利用者はヘッダーの配色の切り替えで選ぶ。
 */
type Lightness = { default: number; hover: number; active: number };

type ToneConfig = {
  label: string;
  hue: number;
  lineHue?: number;
  textHue?: number;
  chromaScale: number;
  lightLift: number;
  liftFrom: number;
  accent: { hue: number; chroma: number; lightness: Lightness };
};

/**
 * 主ボタンなど塗りの色の明度（通常・ホバー・押下）
 *
 * 緑と青の主色と、エラー・削除の赤（`danger`）で同じ明るさにそろえる。
 */
const FILL_LIGHTNESS: Lightness = { default: 0.42, hover: 0.37, active: 0.33 };

export const TONES = {
  green: {
    label: '緑',
    hue: 155,
    chromaScale: 0.5,
    lightLift: 0.2,
    liftFrom: 0.7,
    accent: { hue: 155, chroma: 0.075, lightness: FILL_LIGHTNESS },
  },
  blue: {
    label: '青',
    hue: 240,
    chromaScale: 1,
    lightLift: 0,
    liftFrom: 0.7,
    accent: { hue: 255, chroma: 0.065, lightness: FILL_LIGHTNESS },
  },
  // 面はクリーム（#f6f3ed）、境界線は青灰（#c2cbd3）、文字と主色は紺（#313851）
  creamNavy: {
    label: 'クリーム＋紺',
    hue: 85,
    lineHue: 245,
    textHue: 272,
    chromaScale: 1,
    lightLift: 0,
    liftFrom: 0.7,
    accent: {
      hue: 272,
      chroma: 0.0449,
      lightness: { default: 0.346, hover: 0.3, active: 0.27 },
    },
  },
} as const satisfies Record<string, ToneConfig>;

/** エラー・削除の赤（全トーン共通）。色相と彩度はモックのエラーの色（#8a2f3c）に合わせる */
const DANGER = { hue: 15, chroma: 0.12, lightness: FILL_LIGHTNESS } as const;

/**
 * 状態のチップの色（全トーン共通）
 *
 * 地は明度 0.92、文字は塗りの色と同じ明度（`FILL_LIGHTNESS`）にそろえ、色相と彩度だけを変える。
 * 色相と彩度はモックの状態の色に合わせる。
 * - `recruiting`: 募集中 / `preparing`: 準備中・対応中 / `active`: 進行中・完了
 * - `pending`: 検討中・注意 / `cancelled`: 中止
 */
const STATUS = {
  recruiting: { hue: 355, bgChroma: 0.027, textChroma: 0.12 },
  preparing: { hue: 240, bgChroma: 0.016, textChroma: 0.052 },
  active: { hue: 158, bgChroma: 0.023, textChroma: 0.064 },
  pending: { hue: 80, bgChroma: 0.03, textChroma: 0.076 },
  cancelled: { hue: 20, bgChroma: 0.013, textChroma: 0.07 },
} as const;

const STATUS_BG_LIGHTNESS = 0.92;

type Tone = ToneConfig;
type ToneName = keyof typeof TONES;

/** 既定のトーン（data-tone が無いときの色） */
export const DEFAULT_TONE: ToneName = 'green';

/**
 * ニュートラルの基準ランプ（調整前の明度 L・彩度 C）
 *
 * モック（青灰版）で役割ごとに決めた値。キーは明るい順の段階名で、
 * 用途は semanticTokens 側で割り当てる（ここでは意味を持たせない）。
 */
const MIST_BASE = {
  0: [0.984, 0.0034], // 最も明るい面（カード）
  25: [0.977, 0.0059], // サイドメニュー
  50: [0.962, 0.0076], // 一段沈んだ面（補助ボタン・情報タイル）
  75: [0.942, 0.0101], // タグ・ホバー面
  100: [0.92, 0.0136], // 件数バッジ・選択中のメニュー項目
  150: [0.891, 0.0144], // ページ背景（パネル bg.panel が背景とカードの中間に来る明るさ）
  200: [0.892, 0.0154], // 面の境界線
  300: [0.819, 0.0236], // ホバー時の境界線
  400: [0.775, 0.026], // 未チェックのチェックボックス枠
  450: [0.749, 0.0277], // ホバー下線
  500: [0.66, 0.03], // 入力欄の placeholder・既定のアイコン
  600: [0.51, 0.0322], // 補足テキスト
  650: [0.47, 0.0322], // 入力欄の地の上の案内文字
  800: [0.347, 0.0462], // 本文
  900: [0.221, 0.0347], // 見出し
} as const;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

const toOklch = (
  lightness: number,
  chroma: number,
  hue: number,
  alphaPercent?: number,
) =>
  `oklch(${round(lightness, 3)} ${round(chroma, 4)} ${hue}${alphaPercent === undefined ? '' : ` / ${alphaPercent / 100}`})`;

type MistStep = keyof typeof MIST_BASE;
type AccentStep = 500 | 600 | 700;
type AccentTintStep = 50 | 100 | 200 | 300;

/**
 * 主色の淡い段（選択中の項目の地・ホバーの地・淡い塗り）の明度と、主色の彩度に掛ける割合
 *
 * 主色と同じ色相で彩度を落とし、配色を切り替えると一緒に変わるようにする。
 */
const ACCENT_TINTS: Record<
  AccentTintStep,
  { lightness: number; chromaRatio: number }
> = {
  50: { lightness: 0.965, chromaRatio: 0.15 },
  100: { lightness: 0.935, chromaRatio: 0.27 },
  200: { lightness: 0.885, chromaRatio: 0.4 },
  300: { lightness: 0.8, chromaRatio: 0.6 },
};

/** 主ボタンの影（主色を半透明にしたもの）の不透明度 */
const ACCENT_SHADOW_ALPHAS = [25, 30] as const;

/** カード・パネルの影の色（明度・彩度）と不透明度。色相はトーンの境界線の色相に合わせる */
const SURFACE_SHADOW = {
  lightness: 0.55,
  chroma: 0.06,
  alphas: [12, 18],
} as const;

/** 段階に応じた色相（境界線・文字だけ色相を変えるトーンのため） */
const hueOfStep = (tone: Tone, step: string) => {
  const value = Number(step);
  if (value >= 600) return tone.textHue ?? tone.hue;
  if (value >= 200) return tone.lineHue ?? tone.hue;
  return tone.hue;
};

/** トーンからニュートラルランプの色（段階 → OKLCH 文字列）を求める */
const buildMist = (tone: Tone) =>
  Object.fromEntries(
    Object.entries(MIST_BASE).map(([step, [lightness, chroma]]) => {
      const lifted =
        lightness < tone.liftFrom
          ? lightness
          : lightness + (1 - lightness) * tone.lightLift;
      return [
        step,
        toOklch(lifted, chroma * tone.chromaScale, hueOfStep(tone, step)),
      ];
    }),
  ) as Record<`${MistStep}`, string>;

/** 色相・彩度・明度から塗りの色（通常・ホバー・押下）を求める */
const buildFill = ({
  hue,
  chroma,
  lightness,
}: ToneConfig['accent']): Record<AccentStep, string> => {
  return {
    500: toOklch(lightness.default, chroma, hue),
    600: toOklch(lightness.hover, chroma, hue),
    700: toOklch(lightness.active, chroma, hue),
  };
};

/** 主色の塗り・淡い段（主ボタン・選択中の項目の地・主色の文字） */
const buildAccent = (accent: ToneConfig['accent']) => {
  const tints = Object.fromEntries(
    Object.entries(ACCENT_TINTS).map(([step, { lightness, chromaRatio }]) => [
      step,
      toOklch(lightness, accent.chroma * chromaRatio, accent.hue),
    ]),
  ) as Record<`${AccentTintStep}`, string>;
  return { ...tints, ...buildFill(accent) };
};

/** 影の色（主ボタンの影・カードやパネルの影） */
const buildShadow = (tone: Tone) => {
  const { hue, chroma, lightness } = tone.accent;
  const surfaceHue = tone.lineHue ?? tone.hue;
  return {
    ...Object.fromEntries(
      ACCENT_SHADOW_ALPHAS.map((alpha) => [
        `accent${alpha}`,
        toOklch(lightness.default, chroma, hue, alpha),
      ]),
    ),
    ...Object.fromEntries(
      SURFACE_SHADOW.alphas.map((alpha) => [
        `surface${alpha}`,
        toOklch(
          SURFACE_SHADOW.lightness,
          SURFACE_SHADOW.chroma,
          surfaceHue,
          alpha,
        ),
      ]),
    ),
  } as Record<
    | `accent${(typeof ACCENT_SHADOW_ALPHAS)[number]}`
    | `surface${(typeof SURFACE_SHADOW.alphas)[number]}`,
    string
  >;
};

const toTokens = <K extends string | number>(values: Record<K, string>) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, { value }]),
  ) as Record<K, { value: string }>;

/** 既定トーンのニュートラルランプ（PandaCSS の token 形式） */
export const mistColorValues = toTokens(buildMist(TONES[DEFAULT_TONE]));

/** 既定トーンのアクセント色（PandaCSS の token 形式） */
export const accentColorValues = toTokens(
  buildAccent(TONES[DEFAULT_TONE].accent),
);

/** 既定トーンの影の色（PandaCSS の token 形式） */
export const shadowColorValues = toTokens(buildShadow(TONES[DEFAULT_TONE]));

/** エラー・削除の赤（PandaCSS の token 形式） */
export const dangerColorValues = toTokens(buildFill(DANGER));

/** 状態のチップの地・文字・文字のホバー（PandaCSS の token 形式） */
export const statusColorValues = Object.fromEntries(
  Object.entries(STATUS).map(([name, { hue, bgChroma, textChroma }]) => [
    name,
    toTokens({
      bg: toOklch(STATUS_BG_LIGHTNESS, bgChroma, hue),
      text: toOklch(FILL_LIGHTNESS.default, textChroma, hue),
      textHover: toOklch(FILL_LIGHTNESS.hover, textChroma, hue),
    }),
  ]),
) as Record<
  keyof typeof STATUS,
  Record<'bg' | 'text' | 'textHover', { value: string }>
>;

/**
 * 既定以外のトーン（PandaCSS の `themes` 用）
 *
 * semantic トークンは `var(--colors-mist-*)` / `var(--colors-accent-*)` / `var(--colors-shadow-*)` を参照しているため、
 * `<html data-panda-theme="<名前>">` で base の mist / accent / shadow を差し替えるだけで画面全体の色が切り替わる。
 */
export const toneThemes = Object.fromEntries(
  (Object.keys(TONES) as ToneName[])
    .filter((name) => name !== DEFAULT_TONE)
    .map((name) => [
      name,
      {
        tokens: {
          colors: {
            mist: toTokens(buildMist(TONES[name])),
            accent: toTokens(buildAccent(TONES[name].accent)),
            shadow: toTokens(buildShadow(TONES[name])),
          },
        },
      },
    ]),
);

export type { ToneName };
