import { css } from '@/styled-system/css';

// 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る
export const shell = css({
  containerType: 'inline-size',
  minW: '0',
  p: '6',
  lg: { p: '0' },
});

export const content = css({
  w: 'full',
  maxW: 'contentWidth.wide',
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

// 狭い画面では、見出しではなく横の札を折り返す
export const header_title = css({ whiteSpace: 'nowrap' });

export const header_badges = css({
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1.5',
});

export const notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3',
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

export const card_head = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
});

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
  flexShrink: '0',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const card_moderator = css({
  display: 'flex',
  minW: '0',
  fontSize: 'xs',
  color: 'text.secondary',
});

// 長い名前は途中で省き、「が削除」は残す
export const card_moderatorName = css({ truncate: true });

export const card_moderatorAction = css({ flexShrink: '0' });

export const card_reasonText = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.title',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});
