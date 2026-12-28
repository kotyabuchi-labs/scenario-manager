import { css } from '@/styled-system/css';

// 左の列（NotificationCategories）が並ぶ幅では出さない
export const categoryChecks = css({
  display: 'flex',
  // srOnly の input の基準。無いと、押したときに画面がずれる
  position: 'relative',
  flexWrap: 'wrap',
  columnGap: '5',
  rowGap: '2',
  minW: '0',
  border: 'none',
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const categoryChecks_item = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
  minH: '10',
  rounded: 'md',
  color: 'text.body',
  fontSize: 'sm',
  cursor: 'pointer',
  userSelect: 'none',
  '&:has(input:focus-visible)': {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
});

export const categoryChecks_input = css({ srOnly: true });
