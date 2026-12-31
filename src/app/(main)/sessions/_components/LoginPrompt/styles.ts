import { css } from '@/styled-system/css';

export const loginPrompt = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '1',
  minH: '100',
  gap: '4',
});

export const loginPromptText = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});
