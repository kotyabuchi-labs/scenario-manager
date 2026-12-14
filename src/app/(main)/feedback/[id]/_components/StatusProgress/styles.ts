import { feedbackStatusTone } from '../../../_components/feedbackStatusStyles';

import { css, cva, cx } from '@/styled-system/css';

import type { FeedbackDetail } from '../../../interface';

export const progress_section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const progress_title = css({
  color: 'text.title',
  fontSize: 'md',
  fontWeight: 'semibold',
});

export const progress_steps = css({ listStyle: 'none' });

export const progress_step = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gap: '3',
});

export const progress_track = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  '&:is(li:not(:last-child) > *)::after': {
    content: '""',
    flexGrow: 1,
    w: '0.5',
    bg: 'border.subtle',
  },
  // 到達済みの段階から次へ伸びる線は、マークと同じ主色にする
  '&:is(li[data-state="reached"]:not(:last-child) > *)::after': {
    bg: 'primary.default',
  },
});

const progress_marker = css({
  display: 'grid',
  placeItems: 'center',
  boxSize: '5.5',
  flexShrink: 0,
  borderRadius: 'full',
  fontSize: 'xs',
});

export const progress_upcomingMarker = cx(
  progress_marker,
  css({
    borderWidth: 'thin',
    borderStyle: 'solid',
    borderColor: 'border.default',
    bg: 'bg.card',
  }),
);

// 到達済みと現在の段階。状態ごとの色ではなく主色でそろえ、流れの進み具合として見せる
export const progress_reachedMarker = cx(
  progress_marker,
  css({ bg: 'primary.default', color: 'primary.textOnPrimary' }),
);

export const progress_statusMarker = (status: FeedbackDetail['status']) =>
  cx(progress_marker, feedbackStatusTone({ status }));

export const progress_stepContent = css({
  display: 'flex',
  flexDirection: 'column',
  '&:is(li:not(:last-child) > *)': { pb: '3' },
});

export const progress_stepLabel = cva({
  base: { fontSize: 'sm', color: 'text.body' },
  variants: {
    state: {
      reached: { fontWeight: 'medium' },
      current: { color: 'text.title', fontWeight: 'bold' },
      upcoming: { color: 'text.secondary' },
    },
  },
});

export const progress_note = css({
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: '2',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const progress_closedContent = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '1',
});

export const progress_mergeLink = css({
  fontSize: 'sm',
  color: 'text.body',
  textDecoration: 'underline',
  textUnderlineOffset: '0.5',
  _hover: { color: 'primary.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
