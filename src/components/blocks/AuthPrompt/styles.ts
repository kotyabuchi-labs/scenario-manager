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

export const loginChoices = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
});

export const loginChoices_button = css({
  w: 'full',
  gap: '2.5',
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  color: 'text.title',
  '& svg': { boxSize: '5' },
});

export const lastUsedMark = css({
  position: 'absolute',
  right: '3.5',
  px: '2',
  py: '0.5',
  borderRadius: 'badge.role',
  bg: 'bg.card',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.body',
});
