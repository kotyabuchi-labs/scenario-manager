import { css, cva } from '@/styled-system/css';

export const srOnly = css({ srOnly: true });

export const article = css({ color: 'text.body' });

export const intro = css({
  containerType: 'inline-size',
  containerName: 'recruitment-intro',
  display: 'grid',
  gap: '6',
  minW: '0',
});

export const intro_back = css({
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const intro_header = css({ display: 'grid', gap: '3' });

export const intro_badges = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const intro_system = css({
  px: '2.5',
  py: '1',
  borderRadius: 'lg-plus',
  bg: 'info.subtle',
  color: 'info.text',
  fontSize: 'xs',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const intro_beginner = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  px: '2.5',
  py: '1',
  borderRadius: 'lg-plus',
  bg: 'bg.success',
  color: 'text.success',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const intro_metadata = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  rowGap: '2',
  columnGap: '4',
  color: 'text.secondary',
  fontSize: 'sm',
  overflowWrap: 'anywhere',
});

export const intro_link = css({
  display: 'inline-flex',
  alignItems: 'center',
  minH: '8',
  gap: '1.5',
  '& > svg': { flexShrink: '0' },
  '& strong': { color: 'text.title', fontWeight: 'semibold' },
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

/** 退会した GM。利用者のページが無いのでリンクにしない */
export const intro_person = css({
  display: 'inline-flex',
  alignItems: 'center',
  minH: '8',
  gap: '1.5',
  '& strong': { color: 'text.title', fontWeight: 'semibold' },
});

export const summary = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '3',
  '@container recruitment-intro (min-width: 540px)': {
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  },
});

export const summary_card = css({
  display: 'grid',
  alignContent: 'start',
  gap: '1.5',
  overflowWrap: 'anywhere',
});

export const summary_item = css({ display: 'grid', gap: '1' });
export const summary_label = css({ color: 'text.secondary', fontSize: 'xs' });
export const summary_value = css({
  color: 'text.title',
  fontSize: 'md',
  fontWeight: 'semibold',
});
export const summary_hint = css({
  color: 'text.secondary',
  fontSize: 'sm',
  _empty: { display: 'none' },
});

export const aside = css({
  display: 'grid',
  gap: '4',
  minW: '0',
});

export const body = css({
  display: 'grid',
  gap: '7',
  minW: '0',
});

export const section = css({
  display: 'grid',
  gap: '3',
  scrollMarginTop: '4',
});

export const description = css({
  display: 'block',
  p: {
    base: '4',
    sm: '5',
  },
  lineHeight: 'relaxed',
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});

export const members_list = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  '@container browse-panel-detail (min-width: 620px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  gap: '3',
  listStyleType: 'disc',
});

export const steps_list = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  listStyleType: 'decimal',
});

/** 番号の丸どうしを、丸の中央の高さの線でつなぐ */
export const steps_item = css({
  position: 'relative',
  display: 'grid',
  justifyItems: 'center',
  alignContent: 'start',
  gap: '2',
  px: '1',
  textAlign: 'center',
  '&:not(:first-child)::before': {
    content: '""',
    position: 'absolute',
    top: '3.5',
    right: '[calc(50% + 20px)]',
    left: '[calc(-50% + 20px)]',
    borderTopWidth: 'hairline',
    borderTopStyle: 'solid',
    borderTopColor: 'border.default',
  },
});

export const steps_number = cva({
  base: {
    display: 'grid',
    placeItems: 'center',
    boxSize: '7',
    borderRadius: 'full',
    fontSize: 'xs',
    fontWeight: 'bold',
  },
  variants: {
    current: {
      true: { bg: 'primary.default', color: 'primary.textOnPrimary' },
      false: { bg: 'bg.subtle', color: 'text.body' },
    },
  },
});

export const steps_title = cva({
  base: { fontSize: 'sm', lineHeight: 'supporting' },
  variants: {
    current: {
      true: { color: 'text.title', fontWeight: 'semibold' },
      false: { color: 'text.secondary' },
    },
  },
});
