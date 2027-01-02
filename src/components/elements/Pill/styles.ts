import { cva } from '@/styled-system/css';

/**
 * Badge と Tag の角丸ラベル。
 * 上下の余白はモックの値（通常の行の高さが前提）なので、ラベルの文字は刈り込まない。
 */
export const pill = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1',
    fontWeight: 'semibold',
    fontFamily: 'body',
    border: 'none',
    cursor: 'default',
    userSelect: 'none',
    whiteSpace: 'nowrap',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
  },
  variants: {
    tone: {
      gray: { bg: 'bg.tint', color: 'text.secondary' },
      green: { bg: 'success.subtle', color: 'text.success' },
      pink: { bg: 'invitation.subtle', color: 'invitation.text' },
      orange: { bg: 'warning.subtle', color: 'warning.text' },
      red: { bg: 'cancelled.subtle', color: 'cancelled.text' },
      blue: { bg: 'info.subtle', color: 'info.text' },
      purple: { bg: 'purple.subtle', color: 'purple.text' },
      muted: { bg: 'bg.tint', color: 'text.title' },
      neutralSubtle: { bg: 'bg.subtle', color: 'text.body' },
      // 色の付いた面の上に置く
      card: { bg: 'bg.card', color: 'text.body' },
      // データ駆動の動的色（CSS変数で注入。Tag コンポーネントが使用）
      custom: {
        bg: '[var(--pill-bg, token(colors.bg.muted))]',
        color: '[var(--pill-text, token(colors.text.secondary))]',
      },
    },
    size: {
      xs: {
        px: '2',
        py: '0.5',
        borderRadius: 'badge.role',
        fontSize: 'xs',
        cursor: 'inherit',
        userSelect: 'auto',
      },
      sm: {
        px: 'badge.count',
        py: '0.5',
        borderRadius: 'lg',
        fontSize: 'sm',
      },
      md: {
        px: 'badge.status',
        py: '1',
        borderRadius: 'lg-plus',
        fontSize: 'xs',
      },
    },
  },
  defaultVariants: {
    tone: 'gray',
    size: 'md',
  },
});

/**
 * Pill のステータスドット
 */
export const pillDot = cva({
  base: {
    width: '1.5',
    height: '1.5',
    mx: '0.5',
    borderRadius: 'full',
    flexShrink: '0',
  },
  variants: {
    tone: {
      gray: { backgroundColor: 'icon.default' },
      green: { backgroundColor: 'text.success' },
      pink: { backgroundColor: 'invitation.text' },
      orange: { backgroundColor: 'warning.default' },
      red: { backgroundColor: 'cancelled.text' },
      blue: { backgroundColor: 'info.default' },
      purple: { backgroundColor: 'purple.default' },
      muted: { backgroundColor: 'text.title' },
      neutralSubtle: { backgroundColor: 'text.body' },
      card: { backgroundColor: 'text.body' },
      custom: {
        backgroundColor:
          '[var(--pill-dot, var(--pill-text, token(colors.icon.default)))]',
      },
    },
  },
  defaultVariants: {
    tone: 'gray',
  },
});
