import { defineSlotRecipe } from '@pandacss/dev';

import { controlSizes, segmentSizes } from '../control';

/** タブのリスト、項目、パネルの見た目。 */
export const tabs = defineSlotRecipe({
  className: 'tabs',
  slots: ['list', 'trigger', 'content'],
  base: {
    list: {
      display: 'flex',
      gap: '1',
      padding: '1',
    },
    trigger: {
      fontSize: 'sm',
      fontWeight: 'medium',
      cursor: 'pointer',
      transitionProperty: 'common',
      transitionDuration: 'fast',
      color: 'text.secondary',
      bg: 'transparent',
      border: 'none',
      position: 'relative',
      _disabled: {
        opacity: 'disabled',
        cursor: 'not-allowed',
      },
    },
    content: { p: '4' },
  },
  variants: {
    variant: {
      default: {
        list: {
          bg: 'bg.muted',
          borderRadius: 'md',
        },
        trigger: {
          py: '0',
          px: '4',
          height: '9',
          borderRadius: 'sm',
          _selected: {
            color: 'text.body',
            bg: 'white',
            boxShadow: 'sm',
            // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
            '[data-indicator=ready] &': {
              bg: 'transparent',
              // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
              boxShadow: '[none]',
            },
          },
        },
      },
      segmented: {
        list: { bg: 'bg.muted' },
        trigger: {
          flex: '1',
          minW: '0',
          px: '1',
          fontSize: 'xs',
          fontWeight: 'semibold',
          color: 'text.body',
          _selected: {
            bg: 'bg.card',
            color: 'text.title',
            // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
            '[data-indicator=ready] &': {
              bg: 'transparent',
              // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
              boxShadow: '[none]',
            },
          },
          _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
        },
        content: { p: '0', mt: '2' },
      },
      underline: {
        list: {
          bg: 'transparent',
          borderRadius: 'square',
          borderBottomWidth: 'thin',
          borderBottomStyle: 'solid',
          borderBottomColor: 'border.subtle',
          padding: '0',
        },
        trigger: {
          py: '3',
          px: '4',
          height: 'auto',
          borderRadius: 'square',
          _selected: {
            color: 'primary.500',
            bg: 'transparent',
          },
        },
      },
    },
    size: {
      xs: { list: segmentSizes.xs, trigger: controlSizes.xs },
      sm: { list: segmentSizes.sm, trigger: controlSizes.sm },
      md: { list: segmentSizes.md, trigger: controlSizes.md },
      lg: { list: segmentSizes.lg, trigger: controlSizes.lg },
    },
    selectionShadow: {
      raised: { trigger: { _selected: { boxShadow: 'sm' } } },
      none: {},
    },
  },
  defaultVariants: { variant: 'default' },
});
