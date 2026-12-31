import { css, cva } from '@/styled-system/css';

export const historyFilters_stack = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
  },
  variants: {
    variant: {
      panel: { gap: '5' },
      sheet: { gap: '4' },
    },
  },
});

export const historyFilters_actions = css({
  display: 'flex',
  justifyContent: 'flex-end',
});

export const historyFilters_fieldset = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  minW: '0',
  border: 'none',
  m: '0',
  p: '0',
});

export const historyFilters_legend = css({
  px: '1.5',
  pb: '2',
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const historyFilters_choiceLabel = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
  overflowWrap: 'anywhere',
});

export const historyFilters_count = css({
  flexShrink: '0',
  color: 'text.secondary',
  fontSize: 'xs',
  fontVariantNumeric: 'tabular-nums',
});

export const historyFilters_srOnly = css({ srOnly: true });

/** @internal Story だけで使う */
export const historyFilters_storyFrame = css({
  w: 'sidePanelWidth',
  maxW: 'full',
});
