import { css, cva } from '@/styled-system/css';

export const selectedTimeBlocksPanel = css({
  display: 'grid',
  gap: '3',
});

export const timeBlockListItemLabel = cva({
  base: {
    display: 'grid',
    gridTemplateColumns: { base: 'minmax(0, 1fr)', md: 'auto minmax(0, 1fr)' },
    alignItems: 'baseline',
    columnGap: '3',
    rowGap: '1',
    fontSize: 'sm',
    fontWeight: 'semibold',
    lineHeight: 'tight',
  },
  variants: {
    isPast: {
      true: { color: 'text.secondary', fontWeight: 'normal' },
      false: { color: 'text.title' },
    },
  },
});

export const timeBlockListItemTimeGroup = css({
  display: 'flex',
  alignItems: 'baseline',
  flexWrap: 'wrap',
  columnGap: '2',
  rowGap: '0.5',
});

export const timeBlockListItemActions = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
});

export const timeBlockListItem = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0,1fr) auto',
  gap: '2',
  alignItems: 'center',
  '&:not(:last-child)': {
    pb: '2',
    borderBottomWidth: 'hairline',
    borderBottomStyle: 'solid',
    borderBottomColor: 'border.subtle',
  },
});
