import { css } from '@/styled-system/css';

export const categories_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const categories_title = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'semibold',
});

export const categories_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
});

export const categories_item = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
  px: '4',
  py: '3.5',
  color: 'text.title',
  fontSize: 'md',
});

export const categories_count = css({
  minW: '7',
  px: '2',
  py: '0.5',
  rounded: 'lg',
  bg: 'bg.tint',
  fontSize: 'sm',
  fontWeight: 'semibold',
  textAlign: 'center',
});

export const categories_note = css({
  px: '1.5',
  color: 'text.secondary',
  fontSize: 'xs-plus',
  lineHeight: 'relaxed',
});
