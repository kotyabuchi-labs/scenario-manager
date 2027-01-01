import { css, cx } from '@/styled-system/css';

export const stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

// 履歴への行リンク。シナリオの絞り込みの行（RadioGroup の list）と高さ・角丸を揃える
const row = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minH: '11',
  px: '3',
  py: '2',
  borderRadius: 'xl',
  fontSize: 'sm',
  textAlign: 'start',
  color: 'text.body',
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const historyLink = cx(
  'group',
  row,
  css({
    bg: 'bg.card',
    fontWeight: 'semibold',
  }),
);

export const historyArrow = css({ marginInlineStart: 'auto' });

// モックどおり、見出しも面の中に置く
export const countdownCard = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  p: '5',
});

export const countdownTitle = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const countdown = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: '1.5',
  color: 'text.body',
  fontSize: 'sm',
});

export const days = css({
  color: 'text.title',
  fontSize: '4xl',
  fontWeight: 'semibold',
  letterSpacing: 'tight',
  lineHeight: 'none',
  fontVariantNumeric: 'tabular-nums',
});

export const date = css({
  color: 'text.body',
  fontSize: 'sm',
});

export const sessionLink = cx(
  'group',
  css({
    alignSelf: 'flex-start',
    borderRadius: 'md',
    color: 'text.title',
    fontSize: 'sm',
    fontWeight: 'semibold',
    overflowWrap: 'anywhere',
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  }),
);

export const countdownSkeleton = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const notice = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

/** @internal Story だけで使う */
export const storyFrame = css({ maxW: 'sidePanelWidth', mx: 'auto' });

export const sessionGroupNav_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
  m: '0',
  p: '0',
});

export const sessionGroupNav_link = cx(
  'group',
  css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: 'full',
    minH: '11',
    gap: '3',
    px: '3.5',
    py: '1.5',
    borderRadius: 'xl-plus',
    color: 'text.title',
    fontSize: 'sm',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    _hover: { bg: 'bg.hover' },
    _currentPage: {
      bg: 'bg.card',
      _hover: { bg: 'bg.card' },
    },
    _focusVisible: {
      outline: 'focusRing',
      outlineOffset: '0.5',
    },
  }),
);

export const sessionGroupNav_count = css({ flexShrink: '0' });
export const sessionGroupNav_srOnly = css({ srOnly: true });
