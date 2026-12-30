import { css, cva } from '@/styled-system/css';

export const calendar_layout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '6',
  xl: {
    gridTemplateColumns: 'minmax(0, 1fr) token(sizes.calendarSessionsWidth)',
  },
});

export const monthSessions_aside = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  minW: '0',
});

export const monthSessions_desktopOnly = css({ hideBelow: 'md' });

export const calendar_section = css({
  containerType: 'inline-size',
  containerName: 'calendar-section',
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  minW: '0',
});

export const calendar_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2.5',
});

export const calendar_title = css({
  flexGrow: 1,
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
});

// 見出し・スイッチ・月の送りが1行に収まる幅。狭いときは月の送りを見出しの横に置き、
// スイッチを次の行に左寄せで出す（月の送りだけが離れた行に落ちないように）。
export const calendar_switch = css({
  textAlign: 'end',
  '@container calendar-section (max-width: 559px)': {
    order: 1,
    flexBasis: 'full',
    textAlign: 'start',
  },
});

export const calendar_monthNav = css({
  display: 'flex',
  gap: '1',
});

export const calendar_divider = css({
  '@container calendar-section (max-width: 559px)': { display: 'none' },
  w: '0',
  h: '7',
  mx: '1.5',
  borderInlineStartWidth: 'hairline',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'border.subtle',
});

export const calendar_message = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  px: '1',
  fontSize: 'sm',
  color: 'text.secondary',
});

// 表とスマホの一覧はどちらか一方だけを出すので、包む要素は箱を作らず、
// 月送りのジェスチャーを受けるだけにする（空の箱で section の gap を増やさない）。
export const calendar_gestureArea = css({ display: 'contents' });

export const monthTable_surface = css({
  hideBelow: 'md',
  // 縦のスクロールはブラウザに任せ、横のスワイプは月送りに使う。
  touchAction: 'pan-y',
  w: 'full',
  tableLayout: 'fixed',
  borderCollapse: 'separate',
  borderSpacing: '1.5',
  // border-spacing が表の外周にも入るため、マスまでの余白は計 14px。
  p: '2',
  borderRadius: '3xl',
  bg: 'bg.panel',
});

export const monthTable_weekday = css({
  pt: '0.5',
  pb: '1.5',
  textAlign: 'center',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const monthTable_week = css({
  // 表の行の height は下限として扱われ、内容に合わせて伸びる。
  h: 'tileMinHeight',
});

export const dayCell_surface = css({
  verticalAlign: 'top',
  px: '2',
  py: '2',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  borderRadius: 'xl-plus',
  bg: 'bg.sunken',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  '&[data-has-entries]': { bg: 'bg.raised' },
  '& > ul': { mt: '1' },
  '&[data-outside-month]': {
    bg: 'transparent',
    color: 'text.placeholder',
    opacity: 'disabled',
  },
  '&[data-past]': { opacity: 'disabled' },
  '&:not([data-highlighted]):hover': { borderColor: 'border.default' },
  '&[data-highlighted]': { borderColor: 'border.primary' },
});

export const dayCell_number = css({
  display: 'block',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const agenda_list = css({
  hideFrom: 'md',
  touchAction: 'pan-y',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
  p: '2',
  borderRadius: '3xl',
  bg: 'bg.panel',
  listStyle: 'none',
});

export const agenda_day = css({
  display: 'flex',
  alignItems: 'start',
  gap: '3',
  p: '2',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  borderRadius: 'xl-plus',
  bg: 'bg.raised',
  '&[data-past]': { opacity: 'disabled' },
  '&[data-highlighted]': { borderColor: 'border.primary' },
});

export const dayEntries_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  flex: '1',
  minW: '0',
  listStyle: 'none',
});

const dayEntries_chip = {
  display: 'block',
  px: '1.5',
  borderRadius: 'md',
  fontSize: 'chipLabel',
  fontWeight: 'semibold',
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

export const dayEntries_session = css(dayEntries_chip, {
  py: '0.5',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  _hover: {
    textDecoration: 'underline',
    textDecorationColor: 'border.underlineOnDark',
  },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const dayEntries_availability = css(dayEntries_chip, {
  // 枠線の分だけ上下の余白を減らし、塗りのチップと同じ高さにする
  py: '[calc(token(spacing.0.5) - token(borderWidths.soft))]',
  borderWidth: 'soft',
  borderStyle: 'solid',
  borderColor: 'border.outline',
  color: 'text.body',
});

export const legend_list = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '4',
  px: '1',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const legend_item = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  overflowWrap: 'anywhere',
});

export const legend_swatch = cva({
  base: {
    display: 'block',
    flexShrink: 0,
    w: '2.5',
    h: '2.5',
    borderRadius: 'sm',
  },
  variants: {
    outlined: {
      false: { bg: 'primary.default' },
      true: {
        borderWidth: 'soft',
        borderStyle: 'solid',
        borderColor: 'border.outline',
      },
    },
  },
});

export const srOnly = css({ srOnly: true });
