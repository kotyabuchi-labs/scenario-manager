import { css, cx } from '@/styled-system/css';

export const browse_layout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
  },
});

export const browse_filterColumn = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'flex',
    flexDirection: 'column',
    maxH: 'desktopContentHeight',
  },
});

export const browse_narrowOnly = css({
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const browse_results = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const browse_resultHeader = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '2',
});

export const browse_count = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const browse_sort = css({
  fontSize: 'xs',
  whiteSpace: 'nowrap',
});

export const browse_chips = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const browse_chip = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  minH: '8',
  minW: '0',
  maxW: 'full',
  px: '3',
  py: '1',
  bg: 'bg.subtle',
  boxShadow: 'sm',
  borderRadius: 'xl',
  color: 'text.secondary',
  fontWeight: 'semibold',
  textAlign: 'start',
  cursor: 'pointer',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  '& span': { minW: '0', overflowWrap: 'anywhere' },
  '& svg': { flexShrink: '0' },
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const browse_cards = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '4',
});

export const browse_undated = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const browse_notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  py: '5',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const browse_empty = cx(
  browse_notice,
  css({
    p: {
      base: '6',
      md: '10',
    },
  }),
);

export const browse_emptyTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const srOnly = css({ srOnly: true });
