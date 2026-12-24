import { css } from '@/styled-system/css';

export const viewerUnavailable_container = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
});

// スマホのヘッダーは幅が足りないので、2行に折り返す
export const viewerUnavailable_message = css({
  maxW: { base: '28', md: 'full' },
  fontSize: 'xs',
  color: 'text.secondary',
});

export const viewerUnavailablePage_title = css({ srOnly: true });
