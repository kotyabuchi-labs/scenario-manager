import { css } from '@/styled-system/css';

export const card = css({
  display: 'grid',
  gap: '4',
  p: {
    base: '4',
    sm: '5.5',
  },
  color: 'text.body',
});

export const card_heading = css({
  display: 'grid',
  gap: '1',
});

export const card_title = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'semibold',
  lineHeight: 'snug',
});

export const card_hint = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const card_badge = css({
  alignSelf: 'flex-start',
  justifySelf: 'start',
});
