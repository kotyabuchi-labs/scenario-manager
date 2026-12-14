import { css } from '@/styled-system/css';

export const calendarShell = css({
  display: 'grid',
  gap: '3',
});

export const calendarLegend = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const legendItem = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const legendSwatch = css({
  width: '3.5',
  height: '2.5',
  rounded: 'sm',
  flexShrink: '0',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
});
