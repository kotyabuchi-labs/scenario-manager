import { css } from '@/styled-system/css';

export const srOnly = css({ srOnly: true });

export const positioner = css({
  position: 'absolute',
  inset: '0',
  zIndex: 'localOverlay',
});

export const content = css({
  display: 'flex',
  flexDirection: 'column',
  height: 'full',
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  overflow: 'hidden',
  outline: 'none',
});

export const header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
  pt: '4.5',
  pb: '3',
  pl: '5',
  pr: '4.5',
});

export const title = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

// 本文（ScrollArea の外枠）
export const body = css({
  flex: '1',
  minHeight: '0',
});

export const bodyViewport = css({
  px: '4.5',
  pt: '1',
  pb: '4.5',
});

export const feedback = css({
  px: '4.5',
});

// フッターは同じ面の中の区切りなので border（styling-rules: 同一 elevation の境界）
export const footer = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gap: '2',
  px: '4.5',
  pt: '3.5',
  pb: '4.5',
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
});
