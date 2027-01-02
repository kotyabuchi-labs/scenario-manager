import { css, cva } from '@/styled-system/css';

export const templateCard = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3.5',
  py: '3.5',
  px: '4',
  bg: 'bg.card',
  borderRadius: '3xl-minus',
});

export const templateCard_icon = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: '0',
  w: '11',
  h: '11',
  borderRadius: 'xl-plus',
  bg: 'bg.sunken',
  color: 'text.secondary',
});

export const templateCard_text = css({
  flex: '1',
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
});

export const templateCard_heading = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const templateCard_label = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.body',
  lineHeight: 'tight',
});

export const templateCard_summary = css({
  fontSize: 'sm',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

export const unlinked_divider = css({
  flexBasis: 'full',
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.divider',
});

export const unlinked = css({
  flexBasis: 'full',
  minW: '0',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: '3',
  rowGap: '2',
});

export const unlinked_label = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});

export const unlinked_icon = css({ flexShrink: '0' });

export const unlinked_list = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
  minW: '0',
});

export const unlinked_person = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  minW: '0',
  maxW: 'full',
  py: '0.5',
  ps: '0.5',
  pe: '2.5',
  borderRadius: 'full',
  bg: 'bg.subtle',
  fontSize: 'supporting',
  fontWeight: 'semibold',
  color: 'text.body',
});

/** 長い名前は省略する */
export const unlinked_name = css({ truncate: true, minW: '0' });

export const progressBadge_spinner = css({ animation: 'spin' });

/** 狭いときは、名前の下に全幅で置く */
export const templateSelect = css({
  w: 'full',
  '@container browse-panel-detail (min-width: 560px)': { w: '64' },
});

export const templateCard_newTab = css({ srOnly: true });

/** 狭いときは、名前の下に全幅で置く */
export const templateCard_action = css({
  w: 'full',
  '@container browse-panel-detail (min-width: 560px)': { w: 'auto' },
});

/** 確認の本文は、消す対象のセッションの名前だけ */
export const deleteDialog_sessionName = css({ fontWeight: 'semibold' });

export const deletionNotice_subject = css({ srOnly: true });

/** 削除の結果。結果が出るまでは読み上げだけに使う */
export const deletionNotice = cva({
  base: {
    display: 'block',
    py: '2.5',
    px: '3.5',
    borderRadius: 'xl-plus',
    fontSize: 'supporting',
    lineHeight: 'relaxed',
  },
  variants: {
    state: {
      none: { srOnly: true },
      deleting: { srOnly: true },
      deleted: { bg: 'bg.success', color: 'text.success' },
      failed: { bg: 'bg.error', color: 'error.text' },
    },
  },
});
