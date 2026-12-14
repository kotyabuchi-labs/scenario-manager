import { css } from '@/styled-system/css';

/**
 * Divider のスタイル
 *
 * `<hr>` をセマンティックな区切り線として使う。既定は親幅いっぱい（full）。
 * 部分幅（%指定）のときは中央寄せ（mx: auto）になる。
 */
export const divider = css({
  width: 'var(--divider-width, 100%)',
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
  flexShrink: '0',
  mx: 'auto',
});
