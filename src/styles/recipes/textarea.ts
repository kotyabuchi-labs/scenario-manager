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
  },
  defaultVariants: {
    size: 'md',
    focusStyle: 'ring',
  },
});
