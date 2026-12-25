import { css } from '@/styled-system/css';

export const policyLinks = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  columnGap: '4',
});

export const policyLinks_link = css({
  display: 'inline-flex',
  alignItems: 'center',
  minH: '9',
  borderRadius: 'sm',
  color: 'text.secondary',
  fontSize: 'xs',
  textDecoration: 'none',
  _hover: { color: 'text.title', textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing' },
});
