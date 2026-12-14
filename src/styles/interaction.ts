import { css } from '@/styled-system/css';

/**
 * ホバー・選択の共通表現
 *
 * - ホバーでは要素を動かさない。親（`group` クラス）のホバーでラベルに下線を出す。
 * - 下線は常に引いたまま色だけ transparent → border.underline に変え、滑らかに出す。
 * - 斜線（hatch）は選択中の項目だけに重ねる。ホバーでは出さない。
 */

const underlineBase = {
  textDecorationLine: 'underline',
  textDecorationColor: 'transparent',
  textDecorationThickness: '1px',
  textUnderlineOffset: 'var(--spacing-1)',
  transitionProperty: '[text-decoration-color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
} as const;

/** 親の `group` ホバーで下線が出るラベル */
export const underlineLabel = css({
  ...underlineBase,
  _groupHover: { textDecorationColor: 'border.underline' },
});

/** 濃い地（主ボタン）の上のラベル。下線は白の半透明 */
export const underlineLabelOnDark = css({
  ...underlineBase,
  _groupHover: { textDecorationColor: 'border.underlineOnDark' },
});

/** 選択中の項目に重ねる斜線。要素自身に付ける（`::before` で背面に描く） */
export const hatchSelected = css({
  position: 'relative',
  isolation: 'isolate',
  _before: {
    content: '""',
    position: 'absolute',
    inset: '0',
    // biome-ignore lint/plugin: inherit で親の角丸を受け継ぐ
    borderRadius: '[inherit]',
    // biome-ignore lint/plugin: 選択中の斜線をラベルの背面に置く z-index: -1 のトークンがない
    zIndex: '[-1]',
    pointerEvents: 'none',
    backgroundImage:
      '[repeating-linear-gradient(135deg, token(colors.border.hatch) 0 1px, transparent 1px 7px)]',
  },
});
