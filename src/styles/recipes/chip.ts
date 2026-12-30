import { defineSlotRecipe } from '@pandacss/dev';

/** 選択と削除を独立して操作できるチップ。 */
export const chip = defineSlotRecipe({
  className: 'chip',
  slots: ['root', 'button', 'icon', 'removeButton'],
  base: {
    root: {
      display: 'inline-flex',
      height: 'control.xs',
      borderWidth: 'hairline',
      borderStyle: 'solid',
      borderColor: 'transparent',
      borderRadius: 'xl',
      bg: 'bg.subtle',
      color: 'text.body',
      fontSize: 'sm',
      fontWeight: 'semibold',
      whiteSpace: 'nowrap',
      transitionProperty: 'background-color, border-color, color',
      transitionDuration: 'fast',
      _disabled: { opacity: 'disabled' },
    },
    button: {
      px: '3.5',
      borderRadius: 'xl',
      cursor: 'pointer',
      '&:not(:last-child)': { paddingInlineEnd: '1' },
      _disabled: { cursor: 'not-allowed' },
      _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
    },
    icon: {
      display: 'inline-block',
      verticalAlign: 'text-bottom',
      me: '1',
    },
    removeButton: {
      display: 'grid',
      placeItems: 'center',
      width: '8',
      borderRadius: 'xl',
      cursor: 'pointer',
      _disabled: { cursor: 'not-allowed' },
      _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
    },
  },
  variants: {
    selected: {
      false: {
        root: {
          '&:not([data-disabled]):hover': {
            bg: 'bg.card',
            borderColor: 'border.subtle',
          },
        },
      },
      true: {
        root: { bg: 'bg.selectedStrong', color: 'text.white' },
      },
    },
  },
  defaultVariants: { selected: false },
});
