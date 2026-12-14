import { css } from '@/styled-system/css';

/**
 * PC のアプリヘッダー。
 *
 * 背景（bg.page）の上に直接置く。面・影は持たない。
 * 高さは sizes.desktopHeader（主な操作のボタンの高さ）。画面に収める高さの計算（sizes.desktopContentHeight）も同じトークンを引くので、
 * 高さを変えるときはトークンを直す。
 */
export const header = css({
  display: 'none',
  lg: { display: 'flex' },
  alignItems: 'center',
  gap: '4',
  height: 'desktopHeader',
  px: '2',
  flexShrink: '0',
});

// 画面タイトル（現在のセクション名）
export const title = css({
  minW: '0',
  fontSize: 'lg',
  fontWeight: 'bold',
  color: 'text.title',
  whiteSpace: 'nowrap',
});

export const actions = css({
  display: 'flex',
  alignItems: 'center',
  gap: '4',
  ml: 'auto',
});

export const avatarTrigger = css({
  borderRadius: 'full',
  cursor: 'pointer',
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
});
