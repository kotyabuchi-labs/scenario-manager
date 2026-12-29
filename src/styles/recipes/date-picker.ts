import { defineRecipe } from '@pandacss/dev';

import { controlSizes, fieldGroupFocusStyles, fieldSurface } from '../control';

/** 日付入力欄とカレンダーボタンの外枠。 */
export const datePickerControl = defineRecipe({
  className: 'datePickerControl',
  base: {
    display: 'flex',
    alignItems: 'center',
    ...fieldSurface,
    overflow: 'hidden',
    transitionProperty: 'colors',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    // カレンダーを閉じて中のボタンへフォーカスが戻ったときは、キーボード操作のときだけ示す
    _focusVisibleWithin: { outline: 'focusRing' },
    '&:hover:not(:has(input:disabled))': { bg: 'bg.fieldHover' },
    '&:has(input:disabled)': { opacity: 'disabled' },
  },
  variants: {
    size: controlSizes,
    focusStyle: fieldGroupFocusStyles,
  },
  defaultVariants: { size: 'md', focusStyle: 'ring' },
});
