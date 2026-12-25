import { css } from '@/styled-system/css';

export const privacy_article = css({
  display: 'flex',
  flexDirection: 'column',
  gap: { base: '8', lg: '9' },
  maxW: '3xl',
  mx: 'auto',
  color: 'text.body',
});

export const privacy_enactedOn = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const privacy_text = css({ fontSize: 'md', lineHeight: 'relaxed' });

export const privacy_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  listStyleType: 'disc',
  pl: '6',
  fontSize: 'md',
  lineHeight: 'relaxed',
});

export const privacy_mail = css({
  alignSelf: 'flex-start',
  borderRadius: 'sm',
  color: 'text.title',
  fontSize: 'md',
  overflowWrap: 'anywhere',
  textDecoration: 'underline',
  textUnderlineOffset: '1',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
