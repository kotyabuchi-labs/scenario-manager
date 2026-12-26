import { defineRecipe } from '@pandacss/dev';

import { fieldBorder, fieldFocusStyles, fieldFontSize } from '../control';

/** 最小高さを選べる複数行の入力欄。 */
export const textarea = defineRecipe({
  className: 'textarea',
  jsx: ['Textarea'],
  base: {
    w: 'full',
    px: '3',
    py: '3',
    ...fieldBorder,
    borderRadius: 'control.md',
    bg: 'bg.subtle',
    color: 'text.body',
    ...fieldFontSize,
    fontFamily: 'body',
    outlineStyle: 'none',
    resize: 'vertical',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    _hover: {
      '&:where(:not(:read-only, [data-read-only], [aria-readonly=true], [data-invalid], [aria-invalid=true]))':
        {
          bg: 'bg.muted',
        },
    },
    _focusVisible: {
      outline: 'focusRing',
    },
    _placeholder: {
      color: 'text.secondary',
    },
    _readOnly: { bg: 'bg.sunken' },
    _disabled: {
      opacity: 'disabled',
      cursor: 'not-allowed',
      bg: 'bg.disabled',
      _readOnly: { bg: 'bg.disabled' },
      _hover: {
        bg: 'bg.disabled',
      },
    },
  },
  variants: {
    /** リングに加えてフォーカス時に線と背景を変える場合は field。 */
    focusStyle: fieldFocusStyles,
    /** エラー状態 */
    hasError: {
      true: {
        bg: 'bg.error',
        outline: 'errorRing',
        _focusVisible: { bg: 'bg.cardHover', outline: 'errorRing' },
      },
    },
    /** 最小高さと余白の段。角丸は全サイズで共通。 */
    size: {
      sm: {
        px: '2',
        py: '2',
        minH: '20',
      },
      md: {
        px: '3',
        py: '3',
        minH: 'multilineField',
      },
      lg: {
        px: '4',
        py: '4',
        minH: '40',
      },
    },
    /**
     * 4行を最小に、入力した行より1行多い高さまで自動で伸びる（余白は size md が前提）。
     * field-sizing が無いブラウザでは rows の高さのままで、手で広げられる。
     */
    autoGrow: {
      true: {
        '@supports (field-sizing: content)': {
          fieldSizing: 'content',
          resize: 'none',
          // 4行分と上下の余白、線の太さ
          minH: '[calc(4lh + {spacing.6} + 2px)]',
          // 下の余白を1行分増やして、入力中の行の下に常に空きを残す
          pb: '[calc({spacing.3} + 1lh)]',
        },
      },
    },
  },
  defaultVariants: {
    size: 'md',
    focusStyle: 'ring',
  },
});
