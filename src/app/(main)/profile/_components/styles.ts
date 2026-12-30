import { css, cva } from '@/styled-system/css';

const surface = {
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  boxShadow: 'card.default',
} as const;

export const preview_body = css({
  display: 'grid',
  gap: '4',
});

export const preview_title = css({
  color: 'text.title',
  fontSize: '2xl',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
});

export const preview_subtitle = css({
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
  mt: '2',
});

export const preview_card = css({
  ...surface,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  p: '5',
  overflowWrap: 'anywhere',
});

/** 画像の右下に、アイコンの出どころを重ねる */
export const preview_avatar = css({ position: 'relative' });

export const preview_avatarSource = css({
  position: 'absolute',
  right: '-1',
  bottom: '-1',
  display: 'grid',
  placeItems: 'center',
  p: '1',
  borderRadius: 'full',
  bg: 'bg.card',
});

export const preview_name = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'semibold',
  textAlign: 'center',
});

export const preview_handle = css({
  color: 'text.secondary',
  fontSize: 'sm',
  textAlign: 'center',
});

export const preview_bio = css({
  color: 'text.body',
  fontSize: 'sm',
  mt: '1',
  whiteSpace: 'pre-wrap',
  '&[data-empty="true"]': { color: 'text.placeholder' },
});

export const editor = css({
  display: 'flex',
  minH: '0',
  minW: '0',
  '& > [data-browse-panel]': { flex: '1' },
});

export const form_sections = css({
  display: 'grid',
  gap: '5',
  maxW: 'contentWidth.wide',
  mx: 'auto',
});

export const form_section = css({
  ...surface,
  minW: '0',
  display: 'grid',
  gap: '4',
  p: { base: '4', md: '6' },
});

export const section_title = css({
  color: 'text.title',
  fontSize: 'xl',
  fontWeight: 'semibold',
});

export const form_fields = css({
  display: 'grid',
  alignItems: 'start',
  gap: '4',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

export const field = css({
  display: 'grid',
  gap: '2',
  minW: '0',
});

export const field_label = css({
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'medium',
});

export const field_required = css({
  ms: '1',
  color: 'error.text',
  fontSize: 'xs',
});

export const field_hint = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const field_count = css({
  justifySelf: 'end',
  color: 'text.secondary',
  fontSize: 'xs',
  '&[data-invalid="true"]': { color: 'error.text' },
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

export const account_actions = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '3',
  color: 'text.body',
  fontSize: 'sm',
});

export const notification_status = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '1.5',
    px: '3.5',
    py: '2.5',
    borderRadius: 'xl-plus',
    fontSize: 'sm',
  },
  variants: {
    tone: {
      success: { bg: 'bg.subtle', color: 'text.success' },
      error: { bg: 'error.subtle', color: 'error.text' },
    },
  },
});

export const footer = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '3',
  flexShrink: '0',
  mdDown: {
    position: 'sticky',
    bottom: '[var(--mobile-bottom-nav-offset, 0px)]',
    zIndex: 'sticky',
    mt: '4',
    p: '3',
    borderRadius: '2xl',
    bg: 'bg.card',
    // 下のナビと同じく、本文の上に浮かぶ面の影で見分ける
    boxShadow: 'glass.default',
  },
  md: {
    px: '6',
    py: '4',
    bg: 'bg.panel',
    borderTopWidth: 'hairline',
    borderTopStyle: 'solid',
    borderTopColor: 'border.panel',
    // 画面右下に固定した FAB がボタンに重ならない幅を空ける
    pe: '24',
  },
  lg: { ps: '10' },
});

export const footer_status = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    flex: 'auto',
    gap: '2',
    fontSize: 'sm',
    overflowWrap: 'anywhere',
    _before: {
      w: '2',
      h: '2',
      borderRadius: 'full',
      flexShrink: '0',
    },
    '&:not(:empty)::before': { content: '""' },
  },
  variants: {
    tone: {
      neutral: { color: 'text.secondary', _before: { bg: 'border.default' } },
      error: { color: 'error.text', _before: { bg: 'error.default' } },
      dirty: { color: 'text.body', _before: { bg: 'warning.default' } },
      success: { color: 'text.success', _before: { bg: 'primary.default' } },
    },
  },
});

export const footer_actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '2',
  ms: 'auto',
  // 横幅いっぱいに、2つのボタンを同じ幅で並べる
  mdDown: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    w: 'full',
  },
});

export const footer_button = css({
  mdDown: { px: '2' },
  '&[aria-disabled="true"]': {
    opacity: 'disabled',
    cursor: 'not-allowed',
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

export const channelTemplates_header = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
});
