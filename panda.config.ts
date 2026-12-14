import { defineConfig } from '@pandacss/dev';
import { preset as pandaPreset } from '@pandacss/preset-panda';

import customPreset from '@/styles/preset';
import { toneThemes } from '@/styles/tokens/tone';

const { colors, ...pandaTokens } = pandaPreset.theme?.tokens ?? {};
const definedPandaTokens = Object.fromEntries(
  Object.entries(pandaTokens).flatMap(([name, value]) =>
    value === undefined ? [] : [[name, value]],
  ),
);
// CSS のキーワードに対応するトークンは既存のテーマやスタイルで使う。
const cssColorKeywords = Object.fromEntries(
  Object.entries(colors ?? {}).filter(
    ([name]) => name === 'current' || name === 'transparent',
  ),
);

export default defineConfig({
  preflight: true,
  strictTokens: true,
  strictPropertyValues: true,
  presets: [
    {
      ...pandaPreset,
      theme: {
        ...pandaPreset.theme,
        tokens: { ...definedPandaTokens, colors: cssColorKeywords },
      },
    },
    customPreset,
  ],
  include: ['./src/**/*.{js,jsx,ts,tsx}', './stories/**/*.{js,jsx,ts,tsx}'],
  jsxFramework: 'react', // or 'solid' or 'vue'
  outdir: 'styled-system',
  // Storybook Controls で全バリアントを使用可能にする
  // 配色の切り替え（<html data-panda-theme="blue"> 等）。全テーマを本体の CSS に含める
  themes: toneThemes,
  staticCss: {
    recipes: '*',
    themes: ['*'],
  },
});
