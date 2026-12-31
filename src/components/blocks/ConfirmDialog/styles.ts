import { css } from '@/styled-system/css';

// 取り消せないことも、開いたときに読み上げる説明に含める
export const confirmDialog_description = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const confirmDialog_warning = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2.5',
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.error',
  color: 'error.text',
  fontSize: 'sm',
  lineHeight: 'relaxed',
});

export const confirmDialog_warningIcon = css({
  flexShrink: '0',
  mt: '0.5',
});

export const confirmDialog_warningBody = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const confirmDialog_field = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const confirmDialog_label = css({
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});
