import { css } from '@/styled-system/css';

/**
 * NumberInput スタイル定義 - 画面設計準拠
 *
 * 設計書仕様:
 * - ラベル上部
 * - 入力欄の共通の地（bg.field）
 * - 左側に値表示/入力エリア
 * - 右側に縦並びの上下ボタン（chevron-up/down）
 */

export const numberInput_root = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  w: 'full',
  minW: '0',
});

export const numberInput_label = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
  letterSpacing: 'slightlyLoose',
});

export const numberInput_stepper = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
});

export const numberInput_control = css({
  display: 'flex',
  flexDirection: 'column',
  width: '8',
  flexShrink: '0',
});

export const numberInput_button = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '1',
  w: '8',
  border: 'none',
  bg: 'transparent',
  color: 'icon.default',
  cursor: 'pointer',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.tint',
    color: 'text.body',
  },
  _disabled: {
    opacity: 'muted',
    cursor: 'not-allowed',
    _hover: {
      bg: 'transparent',
    },
  },
});
