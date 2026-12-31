import { definePreset } from '@pandacss/dev';

import { recipes, slotRecipes } from './recipes';
import { semanticTokens } from './semanticTokens';
import { tokens } from './tokens';

// マウス・タップの後にスクリプトで戻ったフォーカス（モーダルを閉じた後のトリガーなど）にはリングを出さない。
// 直前の操作は InteractionModalityTracker が <html data-modality> に記録する。
// テキスト入力欄はクリックでも入力位置を示すため、操作の種類によらず対象にする。
// :where で包み、既存の詳細度を変えない
const textEntrySelector =
  'input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=image], [type=button], [type=submit], [type=reset]), textarea, [contenteditable]:not([contenteditable=false])';
const showFocusRingSelector = `:where(html:not([data-modality=pointer]) *, ${textEntrySelector})`;

export default definePreset({
  name: 'custom-preset',
  conditions: {
    extend: {
      focusVisible: `&:is(:focus-visible, [data-focus-visible])${showFocusRingSelector}`,
      focusVisibleWithin: `&:has(:focus-visible${showFocusRingSelector})`,
    },
  },
  utilities: {
    extend: {
      // ハーフレディングを刈り取り、グリフ実寸（cap〜baseline）でボックスをフィットさせる。
      // アイコン横の単行ラベルの光学的な上下中央揃えに使う。
      // text-box 未対応ブラウザ（Firefox等）では無視され従来表示になる
      textTrim: {
        className: 'text-trim',
        values: { type: 'boolean' },
        transform(value: boolean) {
          if (!value) return {};
          return { textBox: 'trim-both cap alphabetic' };
        },
      },
    },
  },
  theme: {
    extend: {
      tokens,
      recipes,
      slotRecipes,
      keyframes: {
        slideInFromTop: {
          '0%': {
            opacity: '0',
            transform: 'translateY(calc(-1 * var(--spacing-4)))',
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
        slideInUp: {
          '0%': {
            opacity: '0',
            transform: 'translateY(var(--spacing-4))',
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
        slideInFromRight: {
          '0%': {
            opacity: '0',
            transform: 'translateX(var(--spacing-4))',
          },
          '100%': {
            opacity: '1',
            transform: 'translateX(0)',
          },
        },
        // スマホのシート。指で下げた位置（Ark Drawer の --drawer-translate-y）から出入りする
        sheetIn: {
          '0%': { transform: 'translate3d(0, 100%, 0)' },
          '100%': {
            transform: 'translate3d(0, var(--drawer-translate-y, 0px), 0)',
          },
        },
        sheetOut: {
          '0%': {
            transform: 'translate3d(0, var(--drawer-translate-y, 0px), 0)',
          },
          '100%': { transform: 'translate3d(0, 100%, 0)' },
        },
        // 行を上に閉じて消す。行の中身は最小の高さに関わらず切り取る
        collapseUp: {
          '0%': { gridTemplateRows: 'minmax(0, 1fr)', opacity: '1' },
          '100%': { gridTemplateRows: 'minmax(0, 0fr)', opacity: '0' },
        },
        slideOutDown: {
          '0%': {
            opacity: '1',
            transform: 'translateY(0)',
          },
          '100%': {
            opacity: '0',
            transform: 'translateY(var(--spacing-4))',
          },
        },
        fadeIn: {
          '0%': {
            opacity: '0',
          },
          '100%': {
            opacity: '1',
          },
        },
        fadeOut: {
          '0%': {
            opacity: '1',
          },
          '100%': {
            opacity: '0',
          },
        },
        shimmer: {
          '0%': {
            backgroundPosition: '-200% 0',
          },
          '100%': {
            backgroundPosition: '200% 0',
          },
        },
      },
    },
    semanticTokens,
  },
});
