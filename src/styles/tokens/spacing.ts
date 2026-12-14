import { defineTokens } from '@pandacss/dev';

/**
 * Spacing tokens - Apple式 4px単位グリッド
 *
 * 基本単位: 4px
 * 用途の目安:
 * - 0-2: 微調整（アイコン内、密なUI）
 * - 3-4: コンポーネント内の間隔
 * - 5-6: 関連要素間
 * - 7-8: セクション間
 * - 9以上: ページレベルの余白
 */
export const spacing = defineTokens.spacing({
  badge: {
    count: { value: '0.5625rem' },
    status: { value: '0.6875rem' },
  },
  // 線1本ぶんの隙間（区切り線をちょうど収める。線の太さ borderWidths.hairline と同じ値）
  hairline: { value: '{borderWidths.hairline}' },
  // 基本スケール（4px単位）
  0: { value: '0' },
  0.5: { value: '0.125rem' },
  1: { value: '4px' },
  1.5: { value: '0.375rem' },
  2: { value: '8px' },
  2.5: { value: '0.625rem' },
  3: { value: '12px' },
  3.5: { value: '0.875rem' },
  4: { value: '16px' },
  4.5: { value: '{sizes.4.5}' },
  5: { value: '20px' },
  5.5: { value: '1.375rem' },
  6: { value: '24px' },
  7: { value: '28px' },
  8: { value: '32px' },
  9: { value: '36px' },
  10: { value: '40px' },
  12: { value: '48px' },
  16: { value: '64px' },
  20: { value: '80px' },
  30: { value: '7.5rem' },
});
