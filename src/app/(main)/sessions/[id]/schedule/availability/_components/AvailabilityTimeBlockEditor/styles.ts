import { css } from '@/styled-system/css';

export const form = css({
  display: 'grid',
  gap: '3',
  containerType: 'inline-size',
});

export const fields = css({ display: 'grid', gap: '3' });

export const inputRow = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '1',
});

export const duration = css({
  color: 'text.secondary',
  fontSize: 'sm',
  fontVariantNumeric: 'tabular-nums',
});

export const inlineForm = css({
  containerType: 'inline-size',
  display: 'grid',
  gap: '2',
});

export const inlineFields = css({
  display: 'grid',
  gridTemplateColumns: '1fr',
  gap: '2',
  '@container (min-width: 480px)': {
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto',
    alignItems: 'end',
  },
});

export const fieldLabel = css({
  display: 'grid',
  minW: '0',
  gap: '1',
  fontSize: 'xs',
  color: 'text.secondary',
  fontWeight: 'medium',
});

export const inlineError = css({
  fontSize: 'xs',
  color: 'error.text',
});
