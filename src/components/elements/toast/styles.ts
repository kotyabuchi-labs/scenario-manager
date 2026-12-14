import { css } from '@/styled-system/css';

/**
 * Toastコンテナスタイル
 */
export const toastContainer = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '3',
  width: '80',
  padding: '4',
  bg: 'white',
  borderRadius: 'md',
  boxShadow: 'menu.default',
});

/**
 * コンテンツコンテナスタイル
 */
export const toastContent = css({
  flex: '1',
  minWidth: '0',
});

/**
 * タイトルスタイル
 */
export const toastTitle = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
});

/**
 * 説明スタイル
 */
export const toastDescription = css({
  fontSize: 'sm',
  color: 'text.secondary',
  mt: '0.5',
});

/**
 * 閉じるボタンスタイル
 */
export const toastCloseButton = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0',
  bg: 'transparent',
  border: 'none',
  cursor: 'pointer',
  color: 'icon.muted',
  flexShrink: '0',
  _hover: { color: 'icon.default' },
});

/**
 * Successアイコンコンテナスタイル
 */
export const toastIconContainerSuccess = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '6',
  height: '6',
  borderRadius: 'lg',
  flexShrink: '0',
  backgroundColor: 'primary.subtle',
  color: 'primary.500',
});

/**
 * Errorアイコンコンテナスタイル
 */
export const toastIconContainerError = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '6',
  height: '6',
  borderRadius: 'lg',
  flexShrink: '0',
  backgroundColor: 'error.subtle',
  color: 'error.text',
});

/**
 * Infoアイコンコンテナスタイル
 */
export const toastIconContainerInfo = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '6',
  height: '6',
  borderRadius: 'lg',
  flexShrink: '0',
  backgroundColor: 'info.subtle',
  color: 'info.text',
});

/**
 * Warningアイコンコンテナスタイル
 */
export const toastIconContainerWarning = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '6',
  height: '6',
  borderRadius: 'lg',
  flexShrink: '0',
  backgroundColor: 'warning.subtle',
  color: 'warning.text',
});
