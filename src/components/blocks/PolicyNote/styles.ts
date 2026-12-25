import { css } from '@/styled-system/css';

export const note = css({
  w: 'full',
  color: 'text.secondary',
  fontSize: 'xs-plus',
  lineHeight: 'relaxed',
});

export const note_link = css({
  borderRadius: 'sm',
  color: 'text.title',
  textDecoration: 'underline',
  textUnderlineOffset: '1',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const note_newTab = css({ srOnly: true });
