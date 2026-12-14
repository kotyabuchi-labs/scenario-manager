import { css, cva, cx } from '@/styled-system/css';
import { systemTint } from '@/styles/systemColor';

export const head = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const srOnly = css({ srOnly: true });

// 適用中の条件チップ（モックの .chip）
export const chipList = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
  px: '0.5',
});

export const chip = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1.5',
    minH: '8',
    py: '1',
    pl: '2',
    pr: '1.5',
    borderRadius: 'lg',
    bg: 'bg.sunken',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.subtle',
    fontSize: 'xs',
    color: 'text.body',
    cursor: 'pointer',
    transitionProperty: '[background-color]',
    transitionDuration: 'fast',
    transitionTimingFunction: 'default',
    _hover: { bg: 'bg.card' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  },
  variants: {
    isExcluded: {
      true: {
        bg: 'neutral.wash',
        borderColor: 'transparent',
        _hover: { bg: 'neutral.tint' },
      },
    },
  },
});

export const rowList = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

// シナリオ行（モックの .row）
// 淡いシステム色の地はパネルの地と見分けにくいので、白の縁取りで領域を示す
export const rowThumb = css({
  position: 'relative',
  flexShrink: '0',
  width: '10',
  height: '10',
  borderRadius: 'xl',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'bg.card',
  overflow: 'hidden',
});

/** 行のサムネイル。画像が無いときはシステムの色＋白の斜線が見える */
export const rowThumbWithTint = cx(rowThumb, systemTint);

export const rowThumbImage = css({
  objectFit: 'cover',
});

export const empty = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2.5',
  py: '9',
  textAlign: 'center',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const loadMore = css({
  display: 'flex',
  justifyContent: 'center',
  pt: '2.5',
});

// ===== 重ねて開く絞り込みパネル =====

export const dialogPositioner = css({
  position: 'absolute',
  inset: '0',
  zIndex: 'localOverlay',
});

export const dialogContent = css({
  display: 'flex',
  flexDirection: 'column',
  height: 'full',
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  overflow: 'hidden',
  outline: 'none',
});

export const dialogHeader = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
  pt: '4.5',
  pb: '3',
  pl: '5',
  pr: '4.5',
});

export const dialogTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

// 絞り込みダイアログの本文（ScrollArea の外枠）
export const dialogBody = css({
  flex: '1',
  minHeight: '0',
});

export const dialogBodyViewport = css({
  px: '4.5',
  pt: '1',
  pb: '4.5',
});

export const dialogFeedback = css({
  px: '4.5',
});

// フッターは同じ面の中の区切りなので border（styling-rules: 同一 elevation の境界）
export const dialogFooter = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gap: '2',
  px: '4.5',
  pt: '3.5',
  pb: '4.5',
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
});
