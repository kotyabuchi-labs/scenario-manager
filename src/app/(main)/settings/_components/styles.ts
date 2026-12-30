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

export const account_login = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
});

export const account_icon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '8',
  h: '8',
  borderRadius: 'xl',
  bg: 'brand.discord',
  color: 'icon.white',
});

export const discordDm_status = cva({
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
