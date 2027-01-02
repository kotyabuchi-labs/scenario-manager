import { css, cva } from '@/styled-system/css';

/** 目次の列。1列に縮む幅では目次を出さず、題名だけを地に置く */
export const toc = css({
  display: 'grid',
  alignContent: 'start',
  gap: '4',
  '@container two-pane-shell (min-width: 1072px)': {
    px: '5',
    py: '6',
    bg: 'bg.panel',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.panel',
    borderRadius: '3xl-plus',
  },
});

export const toc_nav = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': { display: 'block' },
});

export const section_heading = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
});

/** 見出しと札の組と、スイッチの段。幅が足りなければ札だけを次の行へ送る */
export const push_header = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: '4',
  '& label': { cursor: 'pointer' },
});

export const push_heading = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
});

export const push_note = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
  ms: 'auto',
});

/** 切り替わる対象の札。狭い幅では、保存した直後は「保存しました」に場所を譲る */
export const push_target = cva({
  base: { display: 'inline-flex' },
  variants: {
    isSaved: { true: { display: { base: 'none', md: 'inline-flex' } } },
  },
});

export const push_spinner = css({
  animation: 'spin',
  animationDuration: 'loading',
});

export const push_failure = css({ _empty: { display: 'none' } });

export const pushGuide_steps = css({
  display: 'grid',
  gap: '3',
  counterReset: 'step',
});

/** 番号を前に付けた1つの手順 */
export const pushGuide_step = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
  counterIncrement: 'step',
  _before: {
    content: 'counter(step)',
    display: 'grid',
    placeItems: 'center',
    flexShrink: '0',
    w: '6',
    h: '6',
    mr: '1',
    borderRadius: 'full',
    bg: 'bg.subtle',
    fontSize: 'xs',
  },
});

/** 押していく項目の並び */
export const pushGuide_path = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const pushGuide_next = css({ color: 'text.secondary' });

/** アドレスバーの絵 */
export const pushGuide_addressBar = css({
  display: 'flex',
  alignItems: 'center',
  flex: '1',
  minW: '0',
  gap: '2',
  p: '1',
  pr: '3',
  borderRadius: 'full',
  bg: 'bg.field',
  color: 'text.secondary',
  fontWeight: 'normal',
});

export const pushGuide_host = css({ truncate: true });

/** オンになったスイッチの絵 */
export const pushGuide_switch = css({
  display: 'flex',
  justifyContent: 'flex-end',
  w: '9',
  h: '5',
  p: '0.5',
  borderRadius: 'full',
  bg: 'button.primaryBg',
  _before: {
    content: '""',
    w: '4',
    h: '4',
    borderRadius: 'full',
    bg: 'white',
  },
});

export const pushGuide_siteIcon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '8',
  h: '8',
  borderRadius: 'full',
  bg: 'button.primaryBg',
  color: 'icon.white',
});

export const pushGuide_app = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
});

export const pushGuide_appIcon = css({ borderRadius: 'md' });
export const discord_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
  minW: '0',
  minH: '11',
  '& > h2': { flexShrink: '0' },
});

/** 長い名前は省略する。アカウントの欄では折り返して全部を出す */
export const discord_account = css({
  minW: '0',
  color: 'text.secondary',
  fontSize: 'sm',
  truncate: true,
});

/** 「Discord連携」の節の中の、設定ごとの見出し */
export const discord_itemTitle = css({
  color: 'text.title',
  fontSize: 'md',
  fontWeight: 'semibold',
});

export const discordDm = css({ display: 'grid', gap: '4' });

/** 見出しの横に保存の結果を出す段と、スイッチの位置をそろえる */
export const discordDm_unlinkedSwitch = css({ md: { gridColumn: '3' } });

export const hiddenText = css({ srOnly: true });

/** 見出しとスイッチの段。保存の結果は、幅があれば見出しの横、狭ければ下に出す */
export const discordDm_header = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: '4',
  '& label': { cursor: 'pointer' },
  md: { gridTemplateColumns: 'auto minmax(0, 1fr) auto' },
});

export const discordDm_result = css({
  gridColumn: '1 / -1',
  '&:not(:empty)': { mt: '3' },
  md: {
    gridColumn: '2',
    gridRow: '1',
    '&:not(:empty)': { mt: '0' },
  },
});

/** 種類ごとの行の並び。幅があれば左右へ分ける */
export const notificationKind_groups = css({
  display: 'grid',
  columnGap: '12',
  rowGap: '3',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

/** 片側に続けて並べる見出しと行の組 */
export const notificationKind_column = css({
  display: 'grid',
  alignContent: 'start',
  rowGap: '4',
});

export const notificationKind_groupTitle = css({
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const notificationKind_row = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: '3',
  minH: '13',
});

/** 地の色は、通知の一覧のアイコンにそろえる */
export const notificationKind_icon = cva({
  base: {
    display: 'grid',
    placeItems: 'center',
    w: '8',
    h: '8',
    borderRadius: 'full',
    color: 'text.body',
  },
  variants: {
    tone: {
      info: { bg: 'info.subtle' },
      success: { bg: 'success.subtle' },
      neutral: { bg: 'bg.subtle' },
    },
  },
});

export const notificationKind_label = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: '2',
  rowGap: '1',
  color: 'text.title',
  fontSize: 'sm',
  cursor: 'pointer',
});

export const notificationKind_failure = css({ gridColumn: '1 / -1', mb: '2' });

export const account_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
});

export const account_details = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const account_row = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(max-content, 1fr) minmax(0, 2fr)',
  md: {
    gridTemplateColumns: 'minmax(max-content, token(sizes.36)) minmax(0, 1fr)',
  },
  alignItems: 'center',
  gap: '3',
  py: '3',
  overflowWrap: 'anywhere',
  '&:not(:last-child)': {
    borderBottomWidth: 'hairline',
    borderBottomStyle: 'solid',
    borderBottomColor: 'border.subtle',
  },
  '& > dt': { color: 'text.secondary' },
});

/** 連携が済むと「連携」が消えるので、行でもフォーカスを受け取る */
export const loginMethod_row = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  minH: '11',
  borderRadius: 'sm',
  _focusVisible: { outline: 'focusRing' },
});

export const loginMethod_text = css({ flex: '1', display: 'grid', minW: '0' });

export const loginMethod_account = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const status = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1.5',
    fontSize: 'sm',
  },
  variants: {
    tone: {
      success: { color: 'text.success' },
      error: {
        px: '3.5',
        py: '2',
        borderRadius: 'xl-plus',
        bg: 'error.subtle',
        color: 'error.text',
      },
    },
  },
});

export const policyLinks = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  columnGap: '4',
});

export const policyLinks_link = css({
  display: 'inline-flex',
  alignItems: 'center',
  minH: '9',
  borderRadius: 'sm',
  color: 'text.secondary',
  fontSize: 'xs',
  textDecoration: 'none',
  _hover: { color: 'text.title', textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing' },
});

export const channelTemplates_row = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '3',
});

/** 狭い幅では見出しと矢印だけで伝わるので、読み上げにだけ残す文言 */
export const wideText = css({ mdDown: { srOnly: true } });

/** 狭い幅では、欄のどこを押しても編集の画面へ移れるよう、リンクを欄全体に広げる */
export const channelTemplates = css({ mdDown: { position: 'relative' } });

export const channelTemplates_link = css({
  ms: 'auto',
  mdDown: {
    '& a': { position: 'static', minW: '0', px: '0', bg: 'transparent' },
    '& a::after': { content: '""', position: 'absolute', inset: '0' },
  },
});
