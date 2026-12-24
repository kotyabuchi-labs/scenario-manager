import { defineSlotRecipe } from '@pandacss/dev';

import { controlSizes, segmentSizes } from '../control';

/** 等幅または折り返しのセグメント。 */
export const toggleGroup = defineSlotRecipe({
  className: 'toggleGroup',
  slots: ['root', 'item'],
  base: {
    root: { gap: '1', p: '1' },
    item: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      px: '2.5',
      // 外枠の幅が中身で決まる場所でも、項目の文字を折り返さない
      whiteSpace: 'nowrap',
      fontSize: 'xs',
      fontWeight: 'semibold',
      cursor: 'pointer',
      transitionProperty: 'common',
      transitionDuration: 'fast',
      bg: 'transparent',
      border: 'none',
      _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
      _disabled: {
        color: 'button.disabledText',
        cursor: 'not-allowed',
      },
    },
  },
  variants: {
    size: {
      xs: { root: segmentSizes.xs, item: controlSizes.xs },
      sm: { root: segmentSizes.sm, item: controlSizes.sm },
      md: { root: segmentSizes.md, item: controlSizes.md },
      lg: { root: segmentSizes.lg, item: controlSizes.lg },
    },
    variant: {
      default: {
        root: {
          display: 'flex',
          minWidth: 'min',
          bg: 'bg.muted',
        },
        item: {
          flexGrow: '1',
          flexShrink: '0',
          flexBasis: '0',
          minW: '10',
          color: 'text.secondary',
          '&[data-state=on]': {
            bg: 'white',
            boxShadow: 'sm',
            color: 'text.body',
            // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
            '[data-indicator=ready] &': {
              bg: 'transparent',
              // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
              boxShadow: '[none]',
            },
          },
          '&:hover&:not([data-state=on])': {
            color: 'text.body',
            bg: 'bg.sunken',
          },
        },
      },
      wrapped: {
        root: {
          display: 'flex',
          flexWrap: 'wrap',
          bg: 'bg.muted',
        },
        item: {
          flexGrow: '1',
          flexShrink: '0',
          whiteSpace: 'nowrap',
          color: 'text.body',
          '&[data-state=on]': {
            bg: 'bg.card',
            boxShadow: 'sm',
            color: 'text.title',
            // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
            '[data-indicator=ready] &': {
              bg: 'transparent',
              // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
              boxShadow: '[none]',
            },
          },
          '&:hover:not([data-state=on]):not(:disabled)': {
            bg: 'bg.sunken',
          },
        },
      },
    },
    /** 項目の幅。equal は同じ幅にそろえ、hug は文字の幅に合わせる。 */
    itemWidth: {
      equal: {},
      hug: {
        item: {
          flexGrow: '0',
          flexBasis: 'auto',
          minW: 'auto',
          px: '3.5',
        },
      },
    },
  },
  defaultVariants: { itemWidth: 'equal' },
});
