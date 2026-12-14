import { css, cva } from '@/styled-system/css';

export const notificationRow_link = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '3.5',
  px: '4',
  py: '3.5',
  rounded: '2xl',
  color: 'text.title',
  textDecoration: 'none',
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// 種類ごとの地の色（モックの types の bg）。青=手続きを求める、緑=うまく進んだ、中立=そのほか
export const notificationRow_icon = cva({
  base: {
    flexShrink: '0',
    w: '9',
    h: '9',
    rounded: 'full',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'text.body',
  },
  variants: {
    tone: {
      info: { bg: 'info.subtle' },
      success: { bg: 'success.subtle' },
      neutral: { bg: 'bg.muted' },
    },
  },
});

export const notificationRow_body = css({
  flex: '1',
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const notificationRow_kind = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

// 未読は太く、既読は普通の太さにする
export const notificationRow_title = cva({
  base: { fontSize: 'sm-plus', lineHeight: 'normal' },
  variants: {
    unread: {
      true: { fontWeight: 'bold' },
      false: { fontWeight: 'medium' },
    },
  },
});

// コメントの本文は先頭だけを1行で出す（notifications.display.feedback-comment）
export const notificationRow_detail = css({
  fontSize: 'xs-plus',
  lineHeight: 'relaxed',
  color: 'text.body',
  truncate: true,
});

export const notificationRow_meta = css({
  flexShrink: '0',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: '1.5',
});

export const notificationRow_time = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const notificationRow_unread = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const notificationRow_unreadDot = css({
  w: '2',
  h: '2',
  rounded: 'full',
  bg: 'primary.default',
});
