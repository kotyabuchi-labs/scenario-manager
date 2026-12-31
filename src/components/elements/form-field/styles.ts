import { css } from '@/styled-system/css';

/**
 * FormField スタイル定義 - 画面設計準拠
 */

// フィールドコンテナ
export const formField_container = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

// fieldset用のスタイル（グループ入力用）
// fieldset は中身より狭くならないのが既定なので、長い選択肢がはみ出さないように外す
export const formField_fieldset = css({
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  border: 'none',
  padding: '0',
  margin: '0',
  '& > legend': {
    mb: '1',
  },
});

export const formField_labelRow = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

// ラベル共通スタイル
export const formField_label = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
  letterSpacing: 'slightlyLoose',
});

export const formField_hiddenLegend = css({ srOnly: true });

// 必須マーク
export const formField_required = css({
  color: 'error.default',
  fontSize: 'xs',
  ml: '2',
});

// ヒントテキスト
export const formField_hint = css({
  fontSize: 'xs',
  color: 'text.secondary',
});
