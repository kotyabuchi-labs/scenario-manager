import { creationLayout } from '@/components/blocks/CreationLayout';
import { css, cx } from '@/styled-system/css';

export const importWorkspace_scrollArea = cx(
  creationLayout.creationScrollArea,
  css({
    '@container two-pane-shell (min-width: 1072px)': {
      h: 'desktopContentHeight',
    },
  }),
);

export const importWorkspace_body = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  p: { base: '4', md: '6' },
});

export const importWorkspace_stepAnnouncement = css({ srOnly: true });

export const importSteps_list = css({
  display: 'grid',
  gap: '1',
  listStyleType: 'none',
});

export const importSteps_item = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  fontSize: 'bodyCompact',
  color: 'text.body',
  '&[aria-current="step"]': {
    bg: 'bg.card',
    color: 'text.title',
    fontWeight: 'semibold',
  },
});

export const importSteps_mark = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '6',
  h: '6',
  borderRadius: 'lg',
  borderWidth: 'soft',
  borderStyle: 'solid',
  borderColor: 'border.control',
  fontSize: 'xs',
  fontWeight: 'bold',
  '&[data-filled="true"]': {
    bg: 'primary.default',
    borderColor: 'primary.default',
    color: 'primary.textOnPrimary',
  },
});

export const importSteps_completedLabel = css({ srOnly: true });

/** 見出しは <wbr> の位置でだけ折り返す（語の途中で切らない） */
export const importSidebar_title = cx(
  creationLayout.creationTitle,
  css({ wordBreak: 'keep-all' }),
);

export const importSidebar_sites = css({
  display: 'grid',
  gap: '2',
  listStyleType: 'none',
});

export const importSidebar_site = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
});

export const importSite_mark = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '8',
  h: '8',
  borderRadius: 'lg',
  fontSize: 'xs',
  fontWeight: 'bold',
  '&[data-site="BOOTH"]': {
    bg: 'warning.subtle',
    color: 'warning.text',
  },
  '&[data-site="TALTO"]': {
    bg: 'info.subtle',
    color: 'info.text',
  },
});

export const importSidebar_siteDetails = css({
  display: 'grid',
  color: 'text.secondary',
  fontSize: 'xs',
});

export const importSite_name = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const urlStep_card = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
  minW: '0',
  w: 'full',
  maxW: 'contentWidth.form',
  mx: 'auto',
  p: { base: '5', md: '8' },
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  shadow: 'card.default',
  '@container two-pane-shell (min-width: 1072px)': {
    mt: '16',
    px: '10',
    py: '9',
  },
});

export const urlStep_intro = css({
  display: 'grid',
  gap: '2',
});

export const urlStep_title = css({
  // 段階を切り替えたときにフォーカスを受ける
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  fontSize: { base: 'xl', md: '2xl-plus' },
  fontWeight: 'bold',
  color: 'text.title',
});

export const urlStep_description = css({
  color: 'text.body',
  fontSize: 'bodyCompact',
  lineHeight: 'supporting',
});

export const urlStep_form = css({
  display: 'grid',
  gap: '2.5',
  sm: {
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    '& > :first-child': {
      // ラベル・入力・補足を同じ行の構造で保ち、ボタンを入力と揃える。
      display: 'grid',
      gridTemplateRows: 'subgrid',
      gridColumn: '1',
      gridRow: 'span 3',
      '&:has([role="alert"])': { gridRow: 'span 4' },
    },
  },
});

export const urlStep_submit = css({
  sm: {
    gridColumn: '2',
    gridRow: '2',
    alignSelf: 'center',
    minW: '28',
  },
});

export const urlStep_divider = css({
  borderColor: 'border.subtle',
});

export const urlStep_manual = css({
  display: 'flex',
  flexDirection: { base: 'column', sm: 'row' },
  alignItems: { base: 'flex-start', sm: 'center' },
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '2',
  color: 'text.body',
  fontSize: 'sm',
});

// 自動解析エラーバナー
export const urlStep_autoParseError = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2',
  bg: 'bg.error',
  color: 'error.text',
  py: '3',
  px: '4',
  borderRadius: 'lg',
  fontSize: 'sm',
  lineHeight: 'normal',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  '& > svg': { flexShrink: '0' },
});

// 自動解析ローディング
export const urlStep_loading = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '3',
  py: '4',
  color: 'text.secondary',
  fontSize: 'sm',
});

// スピナーアニメーション
export const urlStep_spinner = css({
  animation: 'spin',
});

export const optionalSection_notice = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2',
  fontSize: 'xs',
  color: 'text.secondary',
  lineHeight: 'relaxed',
});

export const optionalSection_noticeIcon = css({
  flexShrink: '0',
  mt: '0.5',
  color: 'text.placeholder',
});

export const reviewSection_headingRow = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
});

export const reviewSection_intro = css({
  display: 'grid',
  gap: '1',
});

export const reviewSection_hint = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const reviewSection_fieldState = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  flexWrap: 'wrap',
});

export const reviewSection_ranges = css({
  display: 'grid',
  gap: '6',
  lg: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

export const reviewForm_status = css({
  // 段階を切り替えたときにフォーカスを受ける
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: '2',
  rowGap: '1',
  px: '4',
  py: '3',
  borderRadius: 'xl',
  bg: 'info.subtle',
  color: 'info.text',
  fontSize: 'sm',
});

export const sourceAside_card = css({
  display: 'grid',
  gap: '3',
  p: '4',
  minW: '0',
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  shadow: 'card.default',
});

export const sourceAside_site = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'sm',
});

export const sourceAside_title = css({
  color: 'text.title',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const sourceAside_url = css({
  color: 'text.secondary',
  fontSize: 'xs',
  wordBreak: 'break-all',
});

export const sourceAside_newTabLabel = css({ srOnly: true });
