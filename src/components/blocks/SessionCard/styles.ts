import { css, cva, cx } from '@/styled-system/css';
import { systemText, systemTint } from '@/styles/systemColor';

const sessionCard = cva({
  base: {
    position: 'relative',
    display: 'grid',
    alignItems: 'start',
    minW: '0',
    py: '3.5',
    ps: '3.5',
    pe: '5',
    gap: '4.5',
    _focusVisibleWithin: { outline: 'focusRing', outlineOffset: '0.5' },
  },
  variants: {
    layout: {
      inline: { gridTemplateColumns: 'auto minmax(0, 1fr)' },
      stacked: { gridTemplateColumns: 'minmax(0, 1fr)' },
    },
  },
  defaultVariants: { layout: 'inline' },
});

export type SessionCardLayout = (typeof sessionCard.variantMap.layout)[number];

export const sessionCard_container = (layout: SessionCardLayout) =>
  cx('group', sessionCard({ layout }));

export const sessionCard_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
  minW: '0',
});

export const sessionCard_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'start',
  gap: '2',
});

export const sessionCard_chips = css({
  display: 'flex',
  // 状態の印と並べてこの幅を取れないときは、印を次の行に送る
  flexGrow: '1',
  flexBasis: '32',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const sessionCard_statusChips = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const sessionCard_system = cx(
  systemTint,
  systemText,
  css({
    px: '2',
    py: '0.5',
    borderRadius: 'badge.role',
    minW: '0',
    overflowWrap: 'anywhere',
  }),
);

export const sessionCard_beginner = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  color: 'text.success',
  maxW: 'full',
  '& svg': { flexShrink: '0' },
});

export const sessionCard_title = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'bold',
  lineHeight: 'snug',
  overflowWrap: 'anywhere',
});

export const sessionCard_link = css({
  _after: {
    content: '""',
    position: 'absolute',
    inset: '0',
    borderRadius: '3xl',
  },
  _focusVisible: { outline: 'none' },
});

export const sessionCard_description = css({
  lineClamp: 2,
  color: 'text.body',
  fontSize: 'supporting',
  lineHeight: 'relaxed',
  overflowWrap: 'anywhere',
});

export const sessionCard_meta = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: '3.5',
  rowGap: '1.5',
  color: 'text.secondary',
  fontSize: 'supporting',
});

const metaEnd = { marginInlineStart: 'auto' } as const;

export const sessionCard_metaItem = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1',
    minW: '0',
    overflowWrap: 'anywhere',
    '& svg': { flexShrink: '0' },
  },
  variants: { align: { start: {}, end: metaEnd } },
});

export const sessionCard_metaIcon = css({
  display: 'inline-flex',
  flexShrink: '0',
});

export const sessionCard_metaEnd = css(metaEnd);

export const sessionCard_action = cx(
  sessionCard_metaItem(),
  sessionCard_metaEnd,
  css({
    color: 'text.body',
    fontWeight: 'semibold',
  }),
);

export const sessionCard_srOnly = css({ srOnly: true });
