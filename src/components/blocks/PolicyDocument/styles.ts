import { css } from '@/styled-system/css';

export const policy_article = css({
  display: 'flex',
  flexDirection: 'column',
  gap: { base: '8', lg: '9' },
  maxW: '3xl',
  mx: 'auto',
  color: 'text.body',
});

export const policy_enactedOn = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const policy_text = css({ fontSize: 'md', lineHeight: 'relaxed' });

export const policy_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  listStyleType: 'disc',
  pl: '6',
  fontSize: 'md',
  lineHeight: 'relaxed',
});

export const policy_mail = css({
  alignSelf: 'flex-start',
  borderRadius: 'sm',
  color: 'text.title',
  fontSize: 'md',
  overflowWrap: 'anywhere',
  textDecoration: 'underline',
  textUnderlineOffset: '1',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
