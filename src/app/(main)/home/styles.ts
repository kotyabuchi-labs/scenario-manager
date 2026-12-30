import { flatColumnsOnPhone } from '@/components/blocks/BrowsePanel/styles';
import { css, cva, cx } from '@/styled-system/css';

export const srOnly = css({ srOnly: true });

// 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る。
export const pageContainer = css({
  containerType: 'inline-size',
  containerName: 'home',
  p: '6',
  lg: { p: '0' },
});

export const pageGrid = cx(
  flatColumnsOnPhone,
  css({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: '5',
    '@container home (min-width: 1072px)': {
      gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
      gridTemplateRows: 'minmax(0, 1fr)',
      h: 'desktopContentHeight',
    },
  }),
);

export const sidebarColumn = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const mainContainer = css({
  containerType: 'inline-size',
  containerName: 'home-main',
});

export const mainGrid = cx(
  flatColumnsOnPhone,
  css({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    gap: '8',
    '@container home-main (min-width: 1080px)': {
      gridTemplateColumns: 'minmax(0, 1fr) token(sizes.asideColumnWidth)',
      gap: '7',
    },
  }),
);

export const mainColumn = css({
  containerType: 'inline-size',
  containerName: 'home-main-column',
  display: 'flex',
  flexDirection: 'column',
  minW: '0',
  gap: '8',
});

export const greeting = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
});

export const greetingDate = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const greetingTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const greetingSubtitle = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const countdownCard = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  p: '5',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  borderRadius: '3xl',
  fontSize: 'sm',
});

export const countdownLabel = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const countdownDays = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: '1.5',
});

export const countdownNumber = css({
  fontSize: '4xl',
  fontWeight: 'semibold',
  lineHeight: 'tight',
  fontVariantNumeric: 'tabular-nums',
});

export const countdownLink = css({
  display: 'inline-flex',
  alignItems: 'center',
  alignSelf: 'flex-start',
  gap: '1.5',
  mt: '1',
  fontWeight: 'semibold',
  textDecoration: 'underline',
  textDecorationColor: 'transparent',
  textUnderlineOffset: '3px',
  overflowWrap: 'anywhere',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  _hover: { textDecorationColor: 'border.underlineOnDark' },
  _focusVisible: {
    outline: 'focusRing',
    outlineColor: 'primary.textOnPrimary',
    outlineOffset: '0.5',
  },
  '& svg': { flexShrink: '0' },
});

export const sidebarSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const sidebarHeading = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const notice_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const notice_title = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const notice_description = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.body',
});

export const statusContent = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '4',
  // スマホでは面を外して地に直接並べるので、画面の端との余白をここで取る
  mdDown: { p: '6' },
});

export const statusTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const statusDescription = css({
  color: 'text.secondary',
  lineHeight: 'relaxed',
});

export const mainSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
});

export const sessions_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const sessions_grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '3.5',
  '@container home-main-column (min-width: 560px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
});

export const sessions_item = css({
  display: 'grid',
  minW: '0',
});

export const activity_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const activity_list = css({
  display: 'flex',
  flexDirection: 'column',
});

export const activity_item = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '3',
  py: '3',
});

export const activity_details = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  minW: '0',
});

export const activitySkeleton_details = cx(
  activity_details,
  css({ flex: '1' }),
);

export const activitySkeleton_icon = css({ flexShrink: '0' });

export const activitySkeleton_filters = css({
  display: 'flex',
  gap: '1',
});

const activityIconCircle = {
  display: 'grid',
  placeItems: 'center',
  boxSize: '8',
  borderRadius: 'full',
  flexShrink: '0',
} as const;

export const activity_iconCircleBlue = css({
  ...activityIconCircle,
  bg: 'info.subtle',
  color: 'info.text',
});

export const activity_iconCircleGreen = css({
  ...activityIconCircle,
  bg: 'primary.subtle',
  color: 'text.success',
});

export const activity_iconCirclePink = css({
  ...activityIconCircle,
  bg: 'invitation.subtle',
  color: 'invitation.text',
});

export const activity_iconCircleDefault = css({
  ...activityIconCircle,
  bg: 'bg.tint',
  color: 'text.secondary',
});

export const activity_label = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const activity_text = css({
  fontSize: 'sm',
  color: 'text.title',
  lineHeight: 'relaxed',
  overflowWrap: 'anywhere',
});

export const activity_timestamp = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const activity_empty = css({
  fontSize: 'sm',
  color: 'text.secondary',
  textAlign: 'center',
  py: '6',
});

// ========================================
// 空状態
// ========================================
export const emptyState = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  py: '12',
  gap: '4',
  color: 'text.secondary',
});

export const emptyStateIcon = css({
  fontSize: '3xl',
});

export const loadError = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3',
    fontSize: 'sm',
    color: 'text.secondary',
  },
  variants: {
    align: {
      center: { alignItems: 'center', py: '6', textAlign: 'center' },
      start: { alignItems: 'flex-start' },
    },
  },
});

export const emptyStateText = css({
  fontSize: 'md',
  color: 'text.secondary',
  textAlign: 'center',
});

// ========================================
// シナリオグリッド
// ========================================
export const scenarioGrid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '3.5',
  '@container home-main-column (min-width: 480px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  '@container home-main-column (min-width: 760px)': {
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  },
});
