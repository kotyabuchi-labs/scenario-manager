import { css } from '@/styled-system/css';

export const categories_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const categories_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
});

// 行の見た目は、他の一覧の絞り込み（RadioGroup の list）にそろえる
export const categories_item = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
  w: 'full',
  minH: '11',
  px: '3.5',
  py: '1.5',
  rounded: 'xl-plus',
  color: 'text.title',
  fontSize: 'sm',
  textAlign: 'left',
  cursor: 'pointer',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.hover' },
  _pressed: {
    bg: 'bg.card',
    _hover: { bg: 'bg.card' },
    // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
    '[data-indicator=ready] &': {
      bg: 'transparent',
      _hover: { bg: 'transparent' },
    },
  },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const categories_note = css({
  px: '1.5',
  color: 'text.secondary',
  fontSize: 'xs-plus',
  lineHeight: 'relaxed',
});
