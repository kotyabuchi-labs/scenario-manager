import { css } from '@/styled-system/css';

export const yearSummary_container = css({
  containerType: 'inline-size',
  containerName: 'history-year-summary',
});

export const yearSummary_grid = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '3',
  '@container history-year-summary (min-width: 640px)': {
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  },
});

export const yearSummary_tile = css({
  minW: '0',
  display: 'flex',
  flexDirection: 'column-reverse',
  justifyContent: 'flex-end',
  gap: '1',
  px: '5',
  py: '4',
  bg: 'bg.card',
  borderRadius: '3xl',
});

export const yearSummary_label = css({
  fontSize: 'xs',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

export const yearSummary_value = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '1',
  fontSize: 'xs-plus',
  color: 'text.body',
  overflowWrap: 'anywhere',
});

export const yearSummary_number = css({
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const yearSummary_notice = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3',
  px: '4.5',
  py: '5',
  bg: 'bg.card',
  borderRadius: '3xl',
  fontSize: 'sm',
  color: 'text.secondary',
});
