import { flatColumnsOnPhone } from '@/components/blocks/BrowsePanel/styles';
import { css, cx } from '@/styled-system/css';

export const layoutContainer = css({
  containerType: 'inline-size',
  containerName: 'applications',
});

export const pageGrid = cx(
  flatColumnsOnPhone,
  css({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: '5',
    // 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る。
    p: '6',
    lg: { p: '0' },
    '@container applications (min-width: 1072px)': {
      gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
      gridTemplateRows: 'minmax(0, 1fr)',
      h: 'desktopContentHeight',
    },
  }),
);

export const sidePanel_stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const sidePanel_backLink = css({
  alignSelf: 'flex-start',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  minH: '8',
  fontSize: 'sm',
  color: 'text.secondary',
  textDecoration: 'none',
  _hover: { color: 'primary.text' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const sidePanel_filterSection = css({
  display: 'grid',
  gap: '2',
});

export const sidePanel_searchLabel = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const summary_card = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'start',
  gap: '2',
  p: '5',
});

export const summary_title = css({
  fontSize: 'lg',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const summary_date = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const summary_spectators = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const seatMeter_root = css({
  display: 'grid',
  gap: '2',
  w: 'full',
  fontSize: 'sm',
  color: 'text.body',
});

export const seatMeter_label = css({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '2',
});

export const seatMeter_count = css({
  fontWeight: 'bold',
  color: 'text.title',
});

export const seatMeter_segments = css({
  display: 'flex',
  gap: '1',
});

export const seatMeter_segment = css({
  flex: '1',
  h: '2',
  rounded: 'full',
  bg: 'bg.track',
  '&[data-occupied]': { bg: 'primary.default' },
});

export const approval_content = css({
  containerType: 'inline-size',
  containerName: 'application-list',
  display: 'grid',
  gap: '4',
});

export const approval_sort = css({
  fontSize: 'xs',
  whiteSpace: 'nowrap',
});

export const approval_count = css({
  mt: '1.5',
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.secondary',
});

export const approval_grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '3.5',
  listStyleType: 'none',
  '@container application-list (min-width: 672px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  _hidden: { display: 'none' },
});

export const approval_empty = css({
  display: 'grid',
  gap: '1',
  p: '6',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const approval_emptyTitle = css({
  color: 'text.title',
});

export const approval_bulkReject = css({
  justifySelf: 'end',
});

/** 承認・拒否のあとに一覧の下へ出すお知らせ（空のときは隠し、読み上げの場所だけ残す） */
export const approval_notice = css({
  justifySelf: 'center',
  py: '3',
  px: '4.5',
  borderRadius: 'xl',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  fontSize: 'sm',
  _empty: { display: 'none' },
});

// ========================================
// 申請カード
// ========================================
export const card_root = css({
  py: '5',
  px: '5.5',
  gap: '3.5',
  borderRadius: '3xl',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const card_header = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
});

export const card_userInfo = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  flex: '1',
  minW: '0',
});

export const card_userName = css({
  alignSelf: 'flex-start',
  maxW: 'full',
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
  textDecoration: 'none',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const card_appliedAt = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const card_message = css({
  py: '3',
  px: '3.5',
  borderRadius: 'xl',
  bg: 'bg.sunken',
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.body',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const card_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '2.5',
});

export const card_blockNote = css({
  flex: '1',
  minW: '0',
  fontSize: 'sm',
  color: 'text.error',
  _empty: { display: 'none' },
});

export const card_confirmed = css({
  alignSelf: 'flex-start',
});

export const card_errorMessage = css({
  fontSize: 'xs',
  color: 'error.text',
  bg: 'error.subtle',
  p: '2',
  borderRadius: 'md',
});
