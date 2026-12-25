import { css, cva } from '@/styled-system/css';

/** 選んでいる途中であることを示す、画面の縁の線 */
export const screenFrame = css({
  position: 'fixed',
  inset: '0',
  zIndex: 'picker',
  borderWidth: 'thick',
  borderStyle: 'solid',
  borderColor: 'border.primary',
  pointerEvents: 'none',
});

export const highlight = css({
  position: 'fixed',
  left: 'var(--element-x)',
  top: 'var(--element-y)',
  w: 'var(--element-width)',
  h: 'var(--element-height)',
  borderRadius: 'var(--element-radius)',
  zIndex: 'picker',
  outlineWidth: 'thin',
  outlineStyle: 'solid',
  outlineColor: 'border.primary',
  outlineOffset: '0.5',
  bg: 'primary.tint',
  pointerEvents: 'none',
});

export const highlightTag = cva({
  base: {
    position: 'absolute',
    maxW: '60',
    px: '2.5',
    py: '1',
    borderRadius: 'lg',
    bg: 'primary.default',
    color: 'primary.textOnPrimary',
    fontSize: 'xs',
    fontWeight: 'semibold',
    truncate: true,
  },
  variants: {
    isInside: {
      true: { top: '1' },
      false: { bottom: '[calc(100% + {spacing.1.5})]' },
    },
    isAtLeft: { true: { left: '0' }, false: { right: '0' } },
  },
});

export const guide = cva({
  base: {
    position: 'fixed',
    zIndex: 'picker',
    insetInline: { mdDown: '3' },
    left: { md: '[50%]' },
    // left: 50% だけだと幅が画面の半分までになり、狭い PC で文が折り返す
    w: { md: 'max' },
    maxW: { md: '[calc(100vw - {spacing.6})]' },
    transform: { md: 'translateX(-50%)' },
    display: 'flex',
    flexDirection: { base: 'column', md: 'row' },
    alignItems: { md: 'center' },
    gap: { base: '3', md: '6' },
    p: { base: '3.5', md: '3' },
    pl: { md: '5' },
    borderRadius: '3xl',
    bg: 'bg.card',
    boxShadow: 'dialog.default',
  },
  variants: {
    isOnTop: {
      true: { top: '[calc(env(safe-area-inset-top) + {spacing.3})]' },
      false: {
        bottom: {
          base: '[calc(env(safe-area-inset-bottom) + {spacing.3})]',
          md: '7',
        },
      },
    },
  },
});

export const guideStatus = css({
  display: 'flex',
  alignItems: 'center',
  gap: { base: '2.5', md: '3.5' },
  minW: '0',
  minH: '6',
  px: { base: '1', md: '0' },
});

export const guideIcon = css({ flexShrink: '0', color: 'primary.default' });

export const guideText = css({ display: 'grid', gap: '1', minW: '0' });

export const guideTitle = css({
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const guideHint = css({
  display: { base: 'none', md: 'block' },
  fontSize: 'xs',
  color: 'text.secondary',
});

/** 案内の文は、画面の幅で操作の言い方を変える */
export const guideForMobile = css({ display: { md: 'none' } });
export const guideForDesktop = css({ display: { base: 'none', md: 'inline' } });

export const guideActions = css({ display: 'flex', gap: '2', flexShrink: '0' });

export const guideMoveButton = css({ px: '0' });

export const guideCancelButton = css({ flexGrow: { base: '1', md: '0' } });

export const guideConfirmButton = css({ flexGrow: '1' });
