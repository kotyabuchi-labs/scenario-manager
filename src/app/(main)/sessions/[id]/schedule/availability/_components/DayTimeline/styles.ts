import { css, cva } from '@/styled-system/css';

// 名前の列と帯の列で、目盛りの行と各行の高さをそろえる
const tickRowHeight = { h: '5' } as const;
const laneHeight = { h: '7' } as const;

export const srOnly = css({ srOnly: true });

export const dayTimeline_frame = css({
  display: 'grid',
  gridTemplateColumns: '[7rem minmax(0, 1fr)]',
  mt: '3',
});

export const dayTimeline_names = css({
  display: 'grid',
  alignContent: 'start',
  gap: '1',
  pr: '2',
});

export const dayTimeline_tickSpacer = css(tickRowHeight);

export const dayTimeline_name = cva({
  base: {
    ...laneHeight,
    display: 'flex',
    alignItems: 'center',
    gap: '1.5',
    minW: '0',
    color: 'text.body',
    fontSize: 'sm',
    fontWeight: 'semibold',
  },
  variants: {
    tone: {
      common: {},
      required: {},
      spectator: {},
      withdrawn: { opacity: 'disabled' },
    },
  },
});

// 長い名前は1行に収めて省略する（全文は title と帯の読み上げで伝える）
export const dayTimeline_nameText = css({ truncate: true, minW: '0' });

export const dayTimeline_scroll = css({
  minW: '0',
  overflowX: 'auto',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const dayTimeline_chart = css({
  display: 'grid',
  gap: '1',
  minW: '[calc(2.75rem * var(--day-timeline-tick-count))]',
});

export const dayTimeline_lanes = css({
  display: 'grid',
  gap: '1',
});

export const dayTimeline_lane = css({
  ...laneHeight,
  display: 'flex',
  alignItems: 'center',
});

export const dayTimeline_ticks = css({
  ...tickRowHeight,
  display: 'flex',
  alignItems: 'center',
  color: 'text.secondary',
  fontSize: 'xs',
  fontVariantNumeric: 'tabular-nums',
});

export const dayTimeline_tick = css({
  flex: '1',
  whiteSpace: 'nowrap',
});

export const dayTimeline_track = css({
  flex: '1',
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  minH: '6',
  borderRadius: 'md',
  bg: 'bg.sunken',
});

export const dayTimeline_empty = css({
  px: '2',
  py: '0.5',
  color: 'text.secondary',
  fontSize: 'xs',
});

export const dayTimeline_bar = cva({
  base: {
    position: 'absolute',
    insetY: '0',
    left: '[var(--day-timeline-bar-left)]',
    width: '[var(--day-timeline-bar-width)]',
    borderRadius: 'md',
  },
  variants: {
    tone: {
      common: { bg: 'primary.default' },
      required: { bg: 'primary.300' },
      spectator: { bg: 'neutral.tint' },
      withdrawn: { bg: 'neutral.tint', opacity: 'disabled' },
    },
  },
});
