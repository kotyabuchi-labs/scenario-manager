import { defineRecipe } from '@pandacss/dev';

const currentPageSurface = {
  bg: 'primary.subtleHover',
  boxShadow: 'inset 0 0 0 {borderWidths.hairline} {colors.border.focus}',
};
const currentPage = { ...currentPageSurface, _hover: currentPageSurface };

/**
 * カードレシピ - 画面設計準拠
 */
export const card = defineRecipe({
  className: 'card',
  base: {
    display: 'flex',
    flexDirection: 'column',
    bg: 'bg.card',
    boxShadow: 'none',
  },
  variants: {
    interactive: {
      true: {
        cursor: 'pointer',
        transitionProperty: 'background-color',
        transitionDuration: 'fast',
        _hover: {
          bg: 'bg.cardHover',
        },
        _currentPage: currentPage,
        '&:has(a[aria-current="page"])': currentPage,
        _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
      },
    },
    radius: {
      md: { borderRadius: '3xl-minus' },
      lg: { borderRadius: '3xl' },
    },
    overflow: {
      hidden: { overflow: 'hidden' },
      visible: { overflow: 'visible' },
    },
    padding: {
      none: { p: '0' },
      sm: { p: '3' },
      md: { p: '4' },
      lg: { p: '6' },
    },
  },
  defaultVariants: {
    radius: 'lg',
    overflow: 'hidden',
    padding: 'lg',
  },
});
