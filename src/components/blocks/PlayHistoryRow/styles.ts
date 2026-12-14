import { css } from '@/styled-system/css';

export const history_groups = css({
  containerType: 'inline-size',
  containerName: 'play-history',
  display: 'grid',
  gap: '3',
});

export const history_month = css({
  display: 'grid',
  gap: '2.5',
});

export const history_monthHeading = css({
  px: '1',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const history_list = css({
  display: 'grid',
  gap: 'hairline',
  p: '1.5',
  borderRadius: '3xl',
  bg: 'bg.card',
  '& > li': { position: 'relative' },
  // 行の間の区切り線。面の左右の端から 12px 内側（面の余白 6px ＋ 6px）に収め、線と同じ太さの行の間の隙間にぴったり重ねる
  '& > li + li::before': {
    content: '""',
    position: 'absolute',
    insetInline: '1.5',
    top: '0',
    transform: 'translateY(-100%)',
    borderTopStyle: 'solid',
    borderTopWidth: 'hairline',
    borderTopColor: 'border.divider',
  },
});

export const historyRow_link = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gridTemplateAreas: '"date title" "date metadata"',
  alignItems: 'center',
  columnGap: '3',
  rowGap: '2',
  px: '3',
  py: '2.5',
  borderRadius: '2xl',
  color: 'text.title',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  '@container play-history (min-width: 640px)': {
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    gridTemplateAreas: '"date title metadata"',
    columnGap: '4',
    px: '4',
    py: '3',
  },
});

export const historyRow_date = css({ gridArea: 'date' });

export const historyRow_title = css({
  gridArea: 'title',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  minWidth: '0',
  overflowWrap: 'anywhere',
  '& strong': { fontWeight: 'semibold' },
  '&:is(a:hover *, a:focus-visible *) strong': {
    textDecoration: 'underline',
    textUnderlineOffset: '0.5',
  },
});

export const historyRow_system = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const historyRow_metadata = css({
  gridArea: 'metadata',
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: '2.5',
  rowGap: '1.5',
  color: 'text.body',
  fontSize: 'xs',
  '@container play-history (min-width: 640px)': {
    gap: '4',
    fontSize: 'sm',
  },
});

export const historyRow_participants = css({
  '--avatar-overlap': 'calc(token(spacing.1.5) * -1)',
  display: 'flex',
  flexWrap: 'wrap',
  maxWidth: '32',
  rowGap: '1',
  '& > * + *': { marginInlineStart: 'var(--avatar-overlap)' },
});

export const historyRow_avatar = css({
  borderStyle: 'solid',
  borderWidth: 'thin',
  borderColor: 'bg.card',
});

export const historyRow_duration = css({
  textAlign: 'end',
  fontVariantNumeric: 'tabular-nums',
  '@container play-history (min-width: 640px)': {
    minWidth: '16',
  },
});
