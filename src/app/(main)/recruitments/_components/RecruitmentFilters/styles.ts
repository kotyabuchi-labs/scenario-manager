import { css, cx } from '@/styled-system/css';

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
  gap: '2',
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

export const phaseOption = css({
  minH: '11',
  px: '3',
  py: '2',
  borderRadius: 'xl',
  bg: 'bg.card',
  '& [data-part=label]': { flex: '1', minW: '0' },
});

export const phaseLabel = css({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  columnGap: '2',
});

export const systems = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const dateRow = css({
  display: 'grid',
  gridTemplateColumns: '[auto minmax(0, 1fr)]',
  alignItems: 'center',
  gap: '2',
});

export const dateLabel = css({
  pl: '1',
  color: 'text.secondary',
  fontSize: 'sm',
});

export const hint = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const dateHint = cx(hint, css({ px: '1' }));

export const dateError = css({
  px: '1',
  color: 'text.error',
  fontSize: 'xs',
});

export const srOnly = css({ srOnly: true });
