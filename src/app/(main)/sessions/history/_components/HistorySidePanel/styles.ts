import { css } from '@/styled-system/css';

export const historySidePanel_stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const historySidePanel_navigation = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const historySidePanel_divider = css({
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
  w: 'full',
});

/** @internal Story だけで使う */
export const historySidePanel_storyFrame = css({
  maxW: 'sidePanelWidth',
  mx: 'auto',
});
