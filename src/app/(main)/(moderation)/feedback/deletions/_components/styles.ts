import { css } from '@/styled-system/css';

// 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る
export const shell = css({
  containerType: 'inline-size',
  minW: '0',
  p: '6',
  lg: { p: '0' },
});

export const content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const srOnly = css({ srOnly: true });

export const empty = css({
  py: '5',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const list = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '3',
});

export const card = css({ gap: '3', color: 'text.body' });

export const card_category = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const card_title = css({
  fontSize: 'md',
  fontWeight: 'bold',
  lineHeight: 'snug',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const card_description = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const card_meta = css({
  fontSize: 'xs',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

export const card_reason = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  px: '4',
  py: '3',
  bg: 'bg.sunken',
  borderRadius: 'control.md',
});

export const card_reasonLabel = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const card_reasonText = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.title',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});
