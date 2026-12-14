import { css } from '@/styled-system/css';

/**
 * TRPG システムの色（DB 管理の動的色。`@/lib/systemColor` の systemColorStyle で CSS 変数を注入する）
 *
 * - `systemTint`: 画像の無いサムネイルの地（システムのごく淡い色）
 * - `systemText`: システム名ラベルなど、同じ系統の濃い文字色
 * CSS 変数が無いとき（色未設定）は semantic トークンの既定色になる。
 */

export const systemTint = css({
  bg: '[var(--system-tint, token(colors.bg.subtle))]',
});

export const systemText = css({
  color: '[var(--system-text, token(colors.text.secondary))]',
});
