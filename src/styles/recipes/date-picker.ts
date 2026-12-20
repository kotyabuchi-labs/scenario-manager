import { defineRecipe } from '@pandacss/dev';

import { controlSizes, fieldBorder, fieldGroupFocusStyles } from '../control';

/** 日付入力欄とカレンダーボタンの外枠。 */
export const datePickerControl = defineRecipe({
  className: 'datePickerControl',
  base: {
    display: 'flex',
    alignItems: 'center',
    ...fieldBorder,
    bg: 'bg.subtle',
    overflow: 'hidden',
    transitionProperty: 'colors',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    // カレンダーを閉じて中のボタンへフォーカスが戻ったときは、キーボード操作のときだけ示す
    _focusVisibleWithin: { outline: 'focusRing' },
    _hover: { bg: 'bg.muted' },
  },
  variants: {
    size: controlSizes,
    focusStyle: fieldGroupFocusStyles,
  },
  defaultVariants: { size: 'md', focusStyle: 'ring' },
});
