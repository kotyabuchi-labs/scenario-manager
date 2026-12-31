import { css } from '@/styled-system/css';

export const templateCard = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3.5',
  py: '3.5',
  px: '4',
  bg: 'bg.card',
  borderRadius: '3xl-minus',
});

export const templateCard_icon = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: '0',
  w: '11',
  h: '11',
  borderRadius: 'xl-plus',
  bg: 'bg.sunken',
  color: 'text.secondary',
});

export const templateCard_text = css({
  flex: '1',
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
});

export const templateCard_label = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.body',
  lineHeight: 'tight',
});

export const templateCard_summary = css({
  fontSize: 'sm',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

/** 狭いときは、名前の下に全幅で置く */
export const templateSelect = css({
  w: 'full',
  '@container browse-panel-detail (min-width: 560px)': { w: '64' },
});
