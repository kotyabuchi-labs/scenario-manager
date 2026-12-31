import { css } from '@/styled-system/css';

export const tagOptions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const rangeInputs = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '2',
  color: 'text.secondary',
  fontSize: 'sm',
});

export const thumbnailField = css({
  w: 'thumbnail.width',
  maxW: 'full',
});

export const thumbnailUsage = css({
  mt: '1.5',
  color: 'text.secondary',
  fontSize: 'xs',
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
