import { css } from '@/styled-system/css';

export const reviewCard = css({
  gap: '2.5',
  py: '5',
  px: '5.5',
  minW: '0',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const reviewCard_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'start',
  gap: '3',
});

export const reviewCard_author = css({
  display: 'flex',
  flex: '1',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  fontSize: 'sm',
});

export const reviewCard_scenario = css({
  display: 'grid',
  flex: '1',
  gap: '2',
  minW: '0',
});

export const reviewCard_title = css({
  minW: '0',
  justifySelf: 'start',
  overflowWrap: 'anywhere',
  fontWeight: 'semibold',
  color: 'text.title',
  textDecoration: 'none',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const reviewCard_stars = css({
  flexShrink: '0',
  color: 'text.body',
});

export const reviewCard_actionText = css({
  ml: 'auto',
});

export const reviewCard_meta = css({
  m: '0',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const reviewCard_commentText = css({
  m: '0',
  fontSize: 'sm',
  color: 'text.body',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const reviewCard_revealed = css({
  display: 'grid',
  gap: '1.5',
});

export const reviewCard_spoilerLabel = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
  m: '0',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const reviewCard_spoiler = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '3',
  py: '3.5',
  px: '4',
  bg: 'bg.muted',
  borderRadius: '2xl',
});

export const reviewCard_spoilerMessage = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  fontSize: 'sm',
  color: 'text.body',
  '& svg': { flexShrink: '0' },
});

export const reviewCard_hiddenMessage = css({
  m: '0',
  fontSize: 'sm',
  color: 'text.secondary',
});
