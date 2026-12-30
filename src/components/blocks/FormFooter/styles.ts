import { css, cva } from '@/styled-system/css';

export const formFooter = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '3',
  flexShrink: '0',
  mdDown: {
    position: 'sticky',
    bottom: '[var(--mobile-bottom-nav-offset, 0px)]',
    zIndex: 'sticky',
    mt: '4',
    p: '3',
    borderRadius: '2xl',
    bg: 'bg.card',
    // 下のナビと同じく、本文の上に浮かぶ面の影で見分ける
    boxShadow: 'glass.default',
  },
  md: {
    px: '6',
    py: '4',
    bg: 'bg.panel',
    borderTopWidth: 'hairline',
    borderTopStyle: 'solid',
    borderTopColor: 'border.panel',
    // 画面右下に固定した FAB がボタンに重ならない幅を空ける
    pe: '24',
  },
  lg: { ps: '10' },
});

export const formFooter_status = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    flex: 'auto',
    gap: '2',
    fontSize: 'sm',
    overflowWrap: 'anywhere',
    _before: {
      w: '2',
      h: '2',
      borderRadius: 'full',
      flexShrink: '0',
    },
    '&:not(:empty)::before': { content: '""' },
  },
  variants: {
    tone: {
      neutral: { color: 'text.secondary', _before: { bg: 'border.default' } },
      error: { color: 'error.text', _before: { bg: 'error.default' } },
      dirty: { color: 'text.body', _before: { bg: 'warning.default' } },
      success: { color: 'text.success', _before: { bg: 'primary.default' } },
    },
  },
});

export const formFooter_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '2',
  ms: 'auto',
  // 横幅いっぱいに、2つのボタンを同じ幅で並べる
  mdDown: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    w: 'full',
  },
});

export const formFooter_button = css({
  mdDown: { px: '2' },
  '&[aria-disabled="true"]': {
    opacity: 'disabled',
    cursor: 'not-allowed',
  },
});
