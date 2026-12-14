import { css, cva } from '@/styled-system/css';

export const voteButton = cva({
  base: {
    position: 'relative',
    zIndex: 'raised',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.subtle',
    borderRadius: '2xl',
    bg: 'bg.sunken',
    color: 'text.title',
    fontSize: 'lg',
    fontWeight: 'bold',
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 'none',
    cursor: 'pointer',
    transitionProperty: 'colors',
    transitionDuration: 'fast',
    _hover: { bg: 'bg.cardHover', borderColor: 'border.default' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
    _disabled: { cursor: 'wait' },
    '&[aria-pressed="true"]': {
      bg: 'neutral.solid',
      borderColor: 'neutral.solid',
      color: 'text.white',
      // 投票前のホバー（白い面）を打ち消し、濃い面のまま一段濃くする
      _hover: { bg: 'bg.selectedStrong', borderColor: 'bg.selectedStrong' },
    },
  },
  variants: {
    size: {
      default: { w: '16', py: '4' },
      large: {
        w: '20',
        h: '24',
        borderRadius: '3xl-minus',
        fontSize: 'xl',
      },
    },
  },
  defaultVariants: { size: 'default' },
});

export const voteButton_label = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  lineHeight: 'tight',
});
