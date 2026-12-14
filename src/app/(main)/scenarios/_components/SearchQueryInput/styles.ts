import { css, cva } from '@/styled-system/css';

export const field = css({ position: 'relative' });

export const textArea = cva({
  base: {
    position: 'relative',
    flex: '1',
    minW: '0',
    h: 'full',
    fontFamily: 'body',
    fontWeight: 'normal',
    letterSpacing: 'normal',
    lineHeight: 'var(--search-query-line-height)',
  },
  variants: {
    size: {
      sm: {
        '--search-query-line-height':
          'calc(token(sizes.control.xs) - 2 * token(borderWidths.hairline))',
      },
      lg: {
        '--search-query-line-height':
          'calc(token(sizes.control.lg) - 2 * token(borderWidths.hairline))',
      },
    },
  },
});

export const mirror = css({
  position: 'absolute',
  inset: '0',
  display: 'block',
  overflow: 'hidden',
  whiteSpace: 'pre',
  color: 'transparent',
  pointerEvents: 'none',
});

export const textInput = css({
  position: 'absolute',
  inset: '0',
  w: 'full',
  appearance: 'none',
  fontWeight: 'normal',
  letterSpacing: 'normal',
  lineHeight: 'var(--search-query-line-height)',
});

export const highlightKey = cva({
  base: {
    py: '0.5',
    bg: 'primary.subtle',
    borderLeftRadius: 'sm',
    borderRightRadius: 'sm',
  },
  variants: {
    hasValue: { true: { borderRightRadius: 'square' } },
    tone: {
      include: { bg: 'primary.subtle' },
      exclude: { bg: 'neutral.tint' },
      unmatched: { bg: 'error.subtle' },
    },
  },
});

export const highlightValue = cva({
  base: { py: '0.5', bg: 'bg.success', borderRightRadius: 'sm' },
  variants: {
    tone: {
      include: { bg: 'bg.success' },
      exclude: { bg: 'neutral.wash' },
      unmatched: {
        bg: 'bg.error',
        textDecorationLine: 'underline',
        textDecorationStyle: 'wavy',
        textDecorationColor: 'text.error',
        textUnderlineOffset: 'var(--spacing-1)',
      },
    },
  },
});

const keycapStyle = {
  px: '1.5',
  py: '0.5',
  borderRadius: 'md',
  fontFamily: 'body',
  fontWeight: 'medium',
  bg: 'bg.tint',
  color: 'text.body',
} as const;

export const keycap = css({ ...keycapStyle, fontSize: 'xs' });

// 入力欄の右端の「×」。押すと入力中の文字を消す
export const clearButton = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: '7',
  borderRadius: 'full',
  color: 'text.secondary',
  cursor: 'pointer',
  transitionProperty: '[background-color, color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { bg: 'bg.hover', color: 'text.body' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const submitHint = css({
  display: 'none',
  flexShrink: '0',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  color: 'text.secondary',
  md: { display: 'inline-flex' },
});

export const popup = css({
  position: 'absolute',
  zIndex: 'dropdown',
  top: '[100%]',
  left: '0',
  mt: '1.5',
  w: 'full',
  maxW: '96',
  p: '1.5',
  borderRadius: 'xl',
  bg: 'bg.card',
  boxShadow: 'menu.default',
});

export const listHeading = css({
  pt: '1.5',
  pb: '1',
  px: '2.5',
  fontSize: 'labelSmall',
  fontWeight: 'semibold',
  color: 'text.secondary',
  letterSpacing: 'wide',
});

export const options = cva({
  base: {
    position: 'relative',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
  },
  variants: {
    size: {
      sm: { maxH: '36' },
      lg: { maxH: '72' },
    },
  },
});

export const option = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  minH: '9',
  px: '2.5',
  py: '1',
  borderRadius: 'md',
  fontSize: 'sm',
  color: 'text.body',
  cursor: 'pointer',
  _hover: { bg: 'bg.sunken' },
  _selected: { bg: 'bg.sunken' },
});

export const optionLabel = css({
  fontWeight: 'semibold',
  color: 'text.title',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const match = css({
  bg: 'transparent',
  color: 'primary.default',
  textDecoration: 'underline',
  textUnderlineOffset: 'var(--spacing-1)',
});

export const optionDescription = css({
  marginInlineStart: 'auto',
  fontSize: 'xs',
  color: 'text.secondary',
  textAlign: 'end',
});

export const optionShortcut = css({
  display: 'none',
  flexShrink: '0',
  md: {
    display: 'inline-block',
    visibility: 'hidden',
    '[aria-selected="true"] &': { visibility: 'visible' },
  },
});

export const divider = css({
  mt: '1',
  border: 'none',
  borderBlockStartWidth: 'hairline',
  borderColor: 'border.subtle',
});

export const help = css({
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: '3',
  rowGap: '1',
  pt: '2',
  pb: '1',
  px: '2.5',
  fontSize: 'labelSmall',
  color: 'text.secondary',
  '& kbd': { ...keycapStyle, px: '1', py: '0.5' },
});
