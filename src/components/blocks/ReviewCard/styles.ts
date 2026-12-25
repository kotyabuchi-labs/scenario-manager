import { css, cva } from '@/styled-system/css';

export const reviewCard = css({
  gap: '2.5',
  py: '5',
  px: '5.5',
  minW: '0',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const reviewCard_header = cva({
  base: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'start',
    gap: '3',
  },
  variants: {
    // 名前・操作・星が1行に収まる幅では、星を行の中央にそろえる
    singleLine: { true: { alignItems: { md: 'center' } } },
  },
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

// 折り返して次の行に回るスマホでは、文字の左端を上の行にそろえる
export const reviewCard_actionText = css({
  ml: { base: '-3', md: 'auto' },
});

export const reviewCard_ownActions = css({
  display: 'flex',
  gap: '1',
  ml: { base: '-3', md: 'auto' },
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
