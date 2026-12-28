import { defineSlotRecipe } from '@pandacss/dev';

import { controlSizes, segmentSizes } from '../control';

/** 等幅または折り返しのセグメントと、1つずつ離れたボタン形の選択肢。 */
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
          // 等幅に割っても、文字の長い項目の左右の余白を px より狭くしない
          minW: 'max',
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
      option: {
        root: { gap: '1.5', p: '0' },
        item: {
          borderWidth: 'hairline',
          borderStyle: 'solid',
          borderColor: 'transparent',
          bg: 'bg.sunken',
          color: 'text.title',
          fontSize: 'sm',
          '&[data-state=on]': {
            borderColor: 'primary.text',
            bg: 'bg.cardHover',
          },
          '&:hover:not([data-state=on]):not(:disabled)': { bg: 'bg.muted' },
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
  compoundVariants: [
    {
      variant: 'option',
      itemWidth: 'equal',
      css: {
        root: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' },
      },
    },
    {
      variant: 'option',
      itemWidth: 'hug',
      css: {
        root: { display: 'flex', flexWrap: 'wrap' },
        item: { minW: '13', px: '2.5' },
      },
    },
  ],
  defaultVariants: { itemWidth: 'equal' },
});
