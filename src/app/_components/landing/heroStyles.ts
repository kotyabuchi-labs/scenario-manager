import { sectionFrame } from './styles';

import { css, cva, cx } from '@/styled-system/css';

export const hero_section = cx(
  sectionFrame,
  css({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'center',
    gap: '6',
    pt: '10',
    pb: '8',
    md: {
      gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
      pt: '12',
      pb: '10',
    },
    lg: { gap: '8' },
    xl: { gap: '10' },
    '2xl': {
      gridTemplateColumns: 'minmax(0, 37%) minmax(0, 1fr)',
      gap: '16',
      pt: '16',
    },
  }),
);

export const hero_copy = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: { base: '5', xl: '6' },
});

export const hero_kicker = css({
  bg: 'bg.panel',
  color: 'text.body',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.panel',
  borderRadius: 'full',
  px: '3.5',
  py: '1.5',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const hero_title = css({
  fontSize: {
    base: '3xl-plus',
    lg: '4xl',
    xl: '5xl',
    '2xl': '[clamp(token(fontSizes.5xl), 3.33vw, token(fontSizes.6xl))]',
  },
  fontWeight: 'bold',
  lineHeight: 'tight',
  letterSpacing: 'tight',
  color: 'text.title',
});

export const hero_description = css({
  fontSize: { base: 'md', xl: 'lg' },
  color: 'text.body',
  lineHeight: 'loose',
});

export const hero_descriptionBreak = css({
  display: { base: 'none', '2xl': 'inline' },
});

export const hero_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '3',
  mt: '1.5',
});

export const hero_note = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

// 中間幅では二列の例示カードに組み替え、広い画面ではモックの位置関係で重ねる。
export const illustration = css({
  position: 'relative',
  display: { base: 'none', md: 'grid', xl: 'block' },
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: { base: '2.5', lg: '3' },
  alignItems: 'start',
  py: { md: '3', xl: '0' },
  height: { xl: '150', '2xl': '[calc(token(sizes.150) + token(spacing.5))]' },
});

export const illustration_panel = css({
  position: 'absolute',
  top: '0',
  right: '0',
  bottom: '0',
  left: { base: '6', xl: '10' },
  bg: 'bg.panel',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.panel',
  borderRadius: '4xl',
});

const illustrationCard = {
  position: { base: 'relative', xl: 'absolute' },
  minW: '0',
  borderRadius: '3xl',
} as const;

const illustrationSurface = {
  ...illustrationCard,
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  boxShadow: 'card.hover',
} as const;

export const illustration_countdown = css({
  ...illustrationCard,
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  p: { base: '3', lg: '4', xl: '6' },
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  borderRadius: '3xl-plus',
  boxShadow: 'card.hover',
  fontSize: 'sm',
  xl: { top: '[9%]', left: '0', w: '[29%]' },
});

export const illustration_countdownLabel = css({ fontWeight: 'semibold' });

export const illustration_countdownDays = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: '1.5',
});

export const illustration_countdownNumber = css({
  fontSize: { base: '4xl', xl: '5xl' },
  fontWeight: 'semibold',
  lineHeight: 'tight',
  letterSpacing: 'tight',
  fontVariantNumeric: 'tabular-nums',
});

export const illustration_scenario = css({
  ...illustrationSurface,
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  p: '3',
  pb: '4',
  xl: { top: '9', left: '[35%]', w: '[29%]' },
});

export const illustration_scenarioCover = css({
  display: 'flex',
  alignItems: 'flex-end',
  h: { base: '20', lg: '30', xl: '36' },
  p: { base: '2', xl: '3' },
  bg: 'info.subtle',
  borderRadius: '2xl-plus',
});

export const illustration_scenarioDetails = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  px: '1.5',
});

export const illustration_tags = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const illustration_schedule = css({
  ...illustrationSurface,
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'center',
  columnGap: { base: '2', '2xl': '4' },
  rowGap: '2',
  p: '3',
  xl: { top: '[53%]', left: '[14%]', w: '[41%]' },
  '2xl': {
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    pr: '5',
  },
});

export const illustration_scheduleDate = css({
  gridRow: { base: 'span 2', '2xl': 'auto' },
});

export const illustration_scheduleStatus = css({
  gridColumn: { base: '2', '2xl': 'auto' },
  justifySelf: 'start',
});

export const illustration_details = css({
  display: 'flex',
  flexDirection: 'column',
  minW: '0',
  gap: '1',
});

export const illustration_caption = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const illustration_cardTitle = css({
  fontSize: { base: 'sm', xl: 'md' },
  lineHeight: 'snug',
});

export const illustration_metadata = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const illustration_calendar = css({
  ...illustrationSurface,
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  p: { base: '3', xl: '4' },
  fontSize: 'sm',
  gridRow: 'span 2',
  xl: { top: '[44%]', right: '6', w: '[27%]' },
});

export const illustration_calendarGrid = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  rowGap: '1',
  textAlign: 'center',
  fontSize: 'xs',
});

export const illustration_calendarWeekday = css({ color: 'text.secondary' });

export const illustration_calendarDay = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    gap: '0.5',
    h: { base: '6', xl: '[calc(token(sizes.7) + token(spacing.0.5))]' },
  },
  variants: {
    isOutsideMonth: { true: { color: 'text.placeholder' } },
    hasSession: { true: { fontWeight: 'bold' } },
  },
});

export const illustration_calendarDot = cva({
  base: { boxSize: '1', borderRadius: 'full' },
  variants: {
    hasSession: { true: { bg: 'primary.default' } },
  },
});

export const illustration_reminder = css({
  ...illustrationSurface,
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  p: { base: '3', xl: '4' },
  fontSize: 'sm',
  xl: { top: '[76%]', left: '[25%]', w: '[35%]' },
});

export const illustration_reminderIcon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: { base: '8', xl: '10' },
  borderRadius: 'xl-plus',
  bg: 'bg.subtle',
  color: 'text.body',
  fontSize: { base: 'md', xl: 'xl' },
});
