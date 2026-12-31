import { css, cva, cx } from '@/styled-system/css';

export const visuallyHidden = css({ srOnly: true });

export const phaseOverview = css({
  bg: 'bg.card',
  borderRadius: '3xl-plus',
  px: { base: '4', md: '6' },
  py: '5',
});

export const phaseOverview_row = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3.5',
});

export const phaseOverview_track = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '2',
  flexGrow: '1',
  flexBasis: '96',
  minW: '0',
  '@container browse-panel-detail (min-width: 560px)': {
    display: 'flex',
  },
});

export const phaseOverview_trackItem = cva({
  base: {
    flex: '1',
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    minW: '0',
    '&:not(:last-child)::after': {
      content: '""',
      flex: '1',
      h: '0.5',
      bg: 'bg.track',
      display: 'none',
      '@container browse-panel-detail (min-width: 560px)': {
        display: 'block',
      },
    },
  },
  variants: {
    done: {
      true: { '&:not(:last-child)::after': { bg: 'primary.default' } },
    },
  },
});

export const phaseOverview_marker = cva({
  base: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: '0',
    w: '9',
    h: '9',
    borderRadius: 'xl',
    fontSize: 'sm',
    fontWeight: 'semibold',
  },
  variants: {
    state: {
      done: { bg: 'primary.default', color: 'primary.textOnPrimary' },
      current: { bg: 'primary.default', color: 'primary.textOnPrimary' },
      pending: {
        bg: 'bg.card',
        color: 'text.secondary',
        borderWidth: 'soft',
        borderStyle: 'solid',
        borderColor: 'border.subtle',
      },
    },
  },
});

export const phaseOverview_stepLabel = css({
  fontSize: 'sm',
  color: 'text.secondary',
  lineHeight: 'tight',
  '[aria-current="step"] > &': {
    color: 'text.title',
    fontWeight: 'bold',
  },
  '[data-completed] > &': { color: 'text.body' },
});

export const phaseOverview_cancelNote = css({
  mt: '3',
  fontSize: 'xs',
  color: 'error.text',
  bg: 'error.subtle',
  borderRadius: 'md',
  px: '3',
  py: '2',
});

// ========================================
// セクション共通
// ========================================
export const detailSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  minW: '0',
});

export const sectionHeadingRow = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const sectionTitle = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const sectionAction = cx(
  'group',
  css({
    ml: 'auto',
  }),
);

export const phaseAction = cx('group');

export const subtleHr = css({
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
  w: 'full',
});

export const info_details = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))',
  gap: '2.5',
});

export const info_detailItem = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  minW: '0',
  bg: 'bg.sunken',
  borderRadius: '2xl',
  px: '4.5',
  py: '3.5',
});

export const info_detailLabel = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const info_valueText = css({
  fontSize: 'md',
  color: 'text.body',
  fontWeight: 'medium',
  overflowWrap: 'anywhere',
});

export const participants_list = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  '@container browse-panel-detail (min-width: 620px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  gap: '2.5',
  listStyleType: 'disc',
});

export const participants_count = css({
  borderRadius: 'lg',
  bg: 'bg.sunken',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
  px: '2.5',
  py: '1',
});

export const participants_sheetStatus = cva({
  base: { color: 'text.secondary' },
  variants: {
    missing: { true: { color: 'error.text' } },
  },
});

export const participants_csEditWrap = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1',
  minW: '0',
});

// カードの行の高さを文字の行にそろえるため、ボタンは低くして、押せる範囲は ::after で 36px に保つ
export const participants_csEditButton = css({
  position: 'relative',
  h: '4.5',
  minH: '4.5',
  _after: {
    content: '""',
    position: 'absolute',
    insetX: '0',
    top: '[50%]',
    h: '9',
    translate: '[0 -50%]',
  },
});

export const participants_csLink = css({
  color: 'text.body',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const participants_csEditForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const participants_csEditInputRow = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2',
});

export const participants_csEditActions = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const participants_csEditError = css({
  fontSize: 'xs',
  color: 'error.text',
});

/** 担当PCの欄が何を決めるかと、誰に見えるか */
export const participants_slotHint = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '2',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const participants_slotSelect = css({
  w: '32',
  flexShrink: '0',
  // 名前が読めなくなる幅では、名前の下の段に幅いっぱいで置く
  '@container participant-card (max-width: 400px)': { order: '1', w: 'full' },
});

export const participants_slotText = css({
  flexShrink: '0',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});

export const participants_slotError = css({
  mt: '1',
  fontSize: 'xs',
  color: 'error.text',
});

// ========================================
// GMメモ
// ========================================
export const memo_content = css({
  fontSize: 'sm',
  color: 'text.body',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  bg: 'bg.card',
  borderRadius: '3xl',
  px: '5.5',
  py: '4.5',
});

export const participants_actions = css({
  ml: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  justifyContent: 'flex-end',
  gap: '2',
});

export const participants_remind = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: '1',
});

// 押せない理由は画面に出さず、読み上げにだけ伝える
export const participants_remindHint = css({ srOnly: true });

export const emptyText = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

// GMメモ編集
export const memo_editForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const memo_editFooter = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
});

export const memo_editCharCount = css({
  fontSize: 'xs',
  color: 'text.secondary',
  fontWeight: 'medium',
  textAlign: 'right',
  flexShrink: '0',
});

export const memo_editError = css({
  fontSize: 'xs',
  color: 'error.text',
});

export const memo_editActions = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  justifyContent: 'flex-end',
});

// 基本情報 表示追加
export const basicInfo_description = css({
  fontSize: 'md',
  color: 'text.body',
  lineHeight: 'loose',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

// 基本情報 編集フォーム
export const basicInfoEdit_form = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const basicInfoEdit_charCount = css({
  fontSize: 'xs',
  color: 'text.secondary',
  fontWeight: 'medium',
  textAlign: 'right',
});

export const basicInfoEdit_error = css({
  fontSize: 'xs',
  color: 'error.text',
});

export const basicInfoEdit_actions = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  justifyContent: 'flex-end',
});

export const basicInfoEdit_switchRow = css({
  '& > label': {
    w: 'full',
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
  },
});

export const basicInfoEdit_scenarioLabel = css({
  fontSize: 'sm',
  color: 'text.secondary',
  mb: '1',
  fontWeight: 'medium',
  letterSpacing: 'wide',
});

export const basicInfoEdit_scenarioField = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const basicInfoEdit_scenarioValue = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
});

export const basicInfoEdit_scenarioActions = css({
  display: 'flex',
  gap: '1',
});

export const basicInfoEdit_capacity = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const basicInfoEdit_narrowNumber = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '2',
  maxW: '30',
  fontSize: 'sm',
  color: 'text.secondary',
});

// ========================================
// 会場・ツール（サイドバー）
// ========================================
export const tools_lockedBadge = css({ alignSelf: 'flex-start' });

export const tools_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

// ========================================
// タイムライン（サイドバー）
// ========================================
export const timeline_list = css({
  display: 'flex',
  flexDirection: 'column',
});

export const timeline_item = css({
  display: 'grid',
  gridTemplateColumns: '12px minmax(0, 1fr)',
  gap: '4',
  '&:first-child > :first-child::before': { bg: 'primary.default' },
  '&:last-child > :first-child::after': { display: 'none' },
  '&:last-child > :last-child': { pb: '0' },
});

export const timeline_marker = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  pt: '1.5',
  _before: {
    content: '""',
    w: '2.5',
    h: '2.5',
    borderRadius: 'full',
    bg: 'border.subtle',
  },
  _after: {
    content: '""',
    flex: '1',
    w: '0.5',
    bg: 'border.subtle',
  },
});

export const timeline_content = css({
  pb: '4.5',
});

export const timeline_date = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const timeline_description = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
});

export const sessionActions_menuContent = css({
  bg: 'bg.card',
  borderRadius: 'xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  boxShadow: 'card.default',
  p: '2',
  minW: '45',
});

export const sessionActions_menuItem = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '3',
    px: '3',
    py: '2.5',
    borderRadius: 'lg',
    fontSize: 'sm',
    fontWeight: 'medium',
    color: 'text.body',
    cursor: 'pointer',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    _hover: {
      bg: 'bg.sunken',
      color: 'text.title',
    },
    '& svg': {
      color: 'primary.500',
      flexShrink: '0',
      width: '4',
      height: '4',
    },
  },
  variants: {
    danger: {
      true: {
        color: 'error.text',
        _hover: {
          bg: 'error.subtle',
          color: 'error.text',
        },
        '& svg': {
          color: 'error.default',
        },
      },
    },
  },
});

const sessionActions_pendingLink = css({
  pointerEvents: 'none',
  opacity: 'disabled',
  cursor: 'not-allowed',
});
export const sessionActions_link = (
  isPhasePlacement: boolean,
  isPending: boolean,
) =>
  cx(isPhasePlacement && phaseAction, isPending && sessionActions_pendingLink);
export const sessionActions_inline = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  flexWrap: 'nowrap',
  justifyContent: 'flex-end',
  ml: 'auto',
  minW: '0',
});

export const sessionActions_card = css({
  display: 'grid',
  gap: '2',
});

export const detailBar = cva({
  base: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '3',
    px: { base: '4', md: '6' },
    py: '3',
    fontSize: 'sm',
    color: 'text.secondary',
    borderBottomWidth: 'hairline',
    borderBottomStyle: 'solid',
    borderColor: 'border.subtle',
  },
  variants: {
    narrowOnly: {
      true: {
        '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
      },
    },
  },
});
export const detailBackLink = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  minH: '8',
  color: 'text.secondary',
  textDecoration: 'none',
  _hover: { color: 'primary.text', textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
export const detailLayout = css({
  display: 'grid',
  gap: '4',
  '@container browse-panel-detail (min-width: 920px)': {
    '& > [data-browse-panel-detail-toc]': { display: 'none' },
  },
});

export const detailArticle = css({
  display: 'grid',
  gap: '8',
  minW: '0',
  '@container browse-panel-detail (min-width: 920px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 280px',
    gridTemplateRows: 'auto 1fr',
    columnGap: '12',
  },
});

export const detailSectionStack = css({
  display: 'grid',
  gap: '8',
  minW: '0',
  alignContent: 'start',
  '& > [id]': { scrollMarginTop: '20' },
});

export const detailAside = cva({
  base: {
    gap: '5',
    minW: '0',
    '@container browse-panel-detail (min-width: 920px)': {
      display: 'grid',
      gridColumn: '2',
      gridRow: '1 / span 2',
      position: 'sticky',
      top: '8',
      alignSelf: 'start',
    },
  },
  variants: {
    showOnNarrow: {
      true: { display: 'grid' },
      false: {
        display: 'none',
        '&:has(> [data-session-action-card])': { display: 'grid' },
      },
    },
  },
});

export const detailAsideContents = css({
  display: 'none',
  '@container browse-panel-detail (min-width: 920px)': {
    display: 'grid',
    gap: '5',
  },
});

export const detailTocTitle = css({
  mb: '2.5',
  px: '3.5',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const detailIntro = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});
export const detailSystem = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.secondary',
});
export const detailChips = css({ display: 'flex', flexWrap: 'wrap', gap: '2' });
export const detailChip = css({
  borderRadius: 'lg-plus',
  px: '3',
  py: '1',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const detailScenarioLink = css({
  color: 'text.body',
  fontWeight: 'semibold',
  textDecoration: 'underline',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
