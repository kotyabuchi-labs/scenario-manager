import { css, cva } from '@/styled-system/css';

export const tagOptions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const rangeInputs = cva({
  base: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: '2',
    color: 'text.secondary',
    fontSize: 'sm',
  },
  variants: {
    boundLabels: {
      true: {
        alignItems: 'stretch',
        '& > span': {
          alignSelf: 'end',
          h: 'formField',
          display: 'grid',
          alignItems: 'center',
        },
      },
    },
  },
});

export const rangeBound = css({
  display: 'grid',
  gridTemplateRows: '1fr auto',
  gap: '1',
  minW: '0',
});

export const rangeBoundLabel = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1',
  minH: 'control.xs',
  color: 'text.body',
  fontWeight: 'medium',
});

export const thumbnailField = css({
  w: 'thumbnail.width',
  maxW: 'full',
});

export const thumbnailPreview = css({
  position: 'relative',
  h: 'thumbnail.height',
  overflow: 'hidden',
  borderRadius: '3xl',
  bg: 'bg.subtle',
});

export const thumbnailImage = css({
  objectFit: 'cover',
});

export const thumbnailRemove = css({
  position: 'absolute',
  top: '2',
  right: '2',
});
