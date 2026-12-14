import { defineSlotRecipe } from '@pandacss/dev';

const compact = {
  root: {
    width: '11',
    height: '13',
    borderRadius: 'xl',
    fontSize: 'labelSmall',
    lineHeight: 1.1,
  },
  day: { fontSize: 'lg' },
};

const pendingFrame = { border: 'pending', gap: '0.5' };
const accent = { bg: 'primary.default', color: 'text.white' };

/** カードと行で共用する開催日の日付ブロック。 */
export const dateBlock = defineSlotRecipe({
  className: 'dateBlock',
  slots: ['root', 'month', 'day', 'weekday', 'pendingLabel', 'pendingCaption'],
  base: {
    root: {
      display: 'inline-flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      boxSizing: 'border-box',
    },
    day: {
      fontWeight: 'semibold',
      fontVariantNumeric: 'tabular-nums',
    },
    pendingLabel: { fontSize: 'xs', fontWeight: 'semibold' },
    pendingCaption: { fontSize: 'labelSmall', fontWeight: 'medium' },
  },
  variants: {
    size: {
      large: {
        root: {
          width: '18',
          height: '19',
          borderRadius: '2xl-plus',
          fontSize: 'xs',
          lineHeight: 1.15,
        },
        day: { fontSize: '2xl' },
        pendingLabel: { fontSize: 'sm' },
      },
      small: compact,
      monthGrouped: compact,
    },
    tone: {
      default: { root: { bg: 'bg.strong', color: 'text.body' } },
      accent: { root: accent },
      pending: {
        root: { ...pendingFrame, color: 'text.secondary' },
      },
      pendingAccent: { root: { ...pendingFrame, ...accent } },
      loading: { root: { overflow: 'hidden' } },
    },
  },
  defaultVariants: { size: 'large', tone: 'default' },
});
