import { feedbackStatusTone } from '../feedbackStatusStyles';

import { css, cx } from '@/styled-system/css';

import type { Enums } from '@/db/types';

export const stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const sheetActions = css({
  display: 'flex',
  justifyContent: 'flex-end',
});

export const fieldset = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  minW: '0',
  border: 'none',
});

export const legend = css({
  px: '1',
  pb: '2',
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const choice = css({
  minH: '10',
  gap: '3',
  px: '3.5',
  py: '1.5',
  borderRadius: 'xl',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.hover' },
  '&:has(input:focus-visible)': {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
  '& [data-part=label]': { flex: '1', minW: '0' },
});

export const statusLabel = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
});

const count = css({
  flexShrink: '0',
  minW: '7',
  px: '2',
  py: '0.5',
  borderRadius: 'lg',
  fontSize: 'xs',
  fontWeight: 'semibold',
  textAlign: 'center',
});

export const statusCount = (status: Enums<'feedback_status'>) =>
  cx(count, feedbackStatusTone({ status }));

export const srOnly = css({ srOnly: true });
