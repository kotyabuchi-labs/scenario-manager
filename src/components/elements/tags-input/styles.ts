import { css } from '@/styled-system/css';

/**
 * TagsInputコンテナスタイル
 */
export const tagsInputContainer = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  width: 'full',
});

/**
 * ラベルスタイル
 */
export const tagsInputLabel = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
});

/**
 * 必須マーク
 */
export const tagsInputRequired = css({
  color: 'text.error',
});

/**
 * タグリストコンテナスタイル（通常）
 */
export const tagsInputList = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1.5',
  padding: '2',
  bg: 'bg.muted',
  borderRadius: 'md',
  position: 'relative',
});

/**
 * タグリストコンテナスタイル（エラー）
 */
export const tagsInputListError = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1.5',
  padding: '2',
  bg: 'bg.error',
  borderRadius: 'md',
  // ほかの入力欄のエラーと同じく、赤い地と赤いリングで示す
  outline: 'errorRing',
  position: 'relative',
});

/**
 * タグリストコンテナスタイル（disabled）
 */
export const tagsInputListDisabled = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1.5',
  padding: '2',
  bg: 'bg.disabled',
  borderRadius: 'md',
  position: 'relative',
});

/**
 * タグアイテムスタイル
 */
export const tagsInputItem = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
  py: '1',
  px: '2',
  bg: 'white',
  borderRadius: 'xs',
  boxShadow: 'sm',
  fontSize: 'sm',
  color: 'text.body',
});

/**
 * タグ削除ボタン
 */
export const tagsInputRemoveButton = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0',
  bg: 'transparent',
  border: 'none',
  cursor: 'pointer',
  color: 'icon.muted',
  _hover: { color: 'icon.default' },
});

/**
 * 入力フィールド
 */
export const tagsInputField = css({
  flex: '1',
  minWidth: '20',
  bg: 'transparent',
  border: 'none',
  outline: 'none',
  // iPhone の Safari がフォーカス時に拡大しないよう、タッチ操作の端末だけ 16px（control.ts の fieldFontSize と同じ）
  fontSize: 'sm',
  '@media (pointer: coarse)': { fontSize: 'md' },
  color: 'text.body',
  _placeholder: { color: 'text.placeholder' },
  _disabled: { cursor: 'not-allowed' },
});

/**
 * サジェストドロップダウン
 */
export const tagsInputSuggestions = css({
  position: 'absolute',
  top: '[100%]',
  left: '0',
  right: '0',
  mt: '1',
  bg: 'white',
  borderRadius: 'md',
  boxShadow: 'menu.default',
  padding: '1',
  zIndex: 'localDropdown',
});

/**
 * サジェストアイテム
 */
export const tagsInputSuggestionItem = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: 'full',
  height: '9',
  py: '0',
  px: '3',
  bg: 'transparent',
  border: 'none',
  borderRadius: 'sm',
  fontSize: 'sm',
  color: 'text.body',
  cursor: 'pointer',
  textAlign: 'left',
  _hover: { bg: 'primary.subtleHover', color: 'primary.500' },
});

/**
 * エラーメッセージ
 */
export const tagsInputError = css({
  fontSize: 'xs',
  color: 'text.error',
});

/**
 * Disabled状態のコンテナ
 */
export const tagsInputContainerDisabled = css({
  opacity: 'disabled',
});
