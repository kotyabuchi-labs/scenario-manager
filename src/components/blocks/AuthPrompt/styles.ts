import { css } from '@/styled-system/css';

export const loginRequired_panel = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3',
  w: 'full',
  maxW: 'contentWidth.standard',
  mx: 'auto',
  p: { base: '5', md: '8' },
  bg: 'bg.card',
  borderRadius: '2xl',
  boxShadow: 'card.default',
  textAlign: 'center',
});

export const loginRequired_title = css({
  fontSize: 'xl',
  fontWeight: 'bold',
  color: 'text.title',
});

export const loginRequired_message = css({
  color: 'text.body',
  lineHeight: 'relaxed',
});

export const loginRequired_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: '2',
  mt: '3',
});

export const note = css({
  color: 'text.body',
  fontSize: 'sm-plus',
  lineHeight: 'relaxed',
});
