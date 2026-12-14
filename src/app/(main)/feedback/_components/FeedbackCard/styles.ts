import { css, cx } from '@/styled-system/css';

const cardContainer = css({
  position: 'relative',
  isolation: 'isolate',
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'start',
  gap: { base: '3', sm: '4' },
  p: {
    base: '3',
    sm: '4',
  },
  pr: { sm: '5' },
  color: 'text.body',
});

export const card_container = cx('group', cardContainer);

export const card_body = css({
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const card_badges = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const card_category = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
});

export const card_title = css({
  fontSize: 'md',
  fontWeight: 'bold',
  lineHeight: 'snug',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const card_link = css({
  _after: {
    content: '""',
    position: 'absolute',
    inset: '0',
    borderRadius: '3xl-minus',
  },
  _focusVisible: {
    outline: 'none',
    '&::after': { outline: 'focusRing', outlineOffset: '0.5' },
  },
});

export const card_description = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  lineClamp: 2,
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
});

export const card_metadata = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: '3.5',
  rowGap: '1',
  fontSize: 'xs',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

export const card_comments = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
});

export const card_screenReaderOnly = css({ srOnly: true });
