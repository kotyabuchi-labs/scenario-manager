import { css } from '@/styled-system/css';

export const skeletonStatus_label = css({ srOnly: true });

/**
 * Skeletonのベーススタイル（アニメーションあり）
 */
export const skeleton_baseAnimated = css({
  bg: 'bg.track',
  backgroundImage:
    '[linear-gradient(90deg, token(colors.bg.track) 0%, token(colors.bg.muted) 50%, token(colors.bg.track) 100%)]',
  backgroundSize: '[200% 100%]',
  animationName: 'shimmer',
  animationDuration: 'loading',
  animationIterationCount: 'infinite',
});

/**
 * Skeletonのベーススタイル（アニメーションなし）
 */
export const skeleton_baseStatic = css({
  bg: 'bg.track',
  backgroundImage: 'none',
  // biome-ignore lint/plugin: 静止状態に切り替える none が Panda の animations トークンにない
  animation: '[none]',
});

/**
 * テキストバリアントのスタイル
 */
export const skeleton_text = css({
  borderRadius: 'xs',
});

/**
 * 円形バリアントのスタイル
 */
export const skeleton_circle = css({
  borderRadius: 'full',
});

/**
 * 長方形バリアントのスタイル
 */
export const skeleton_rectangle = css({
  borderRadius: 'md',
});

/**
 * 複数行テキストのコンテナスタイル
 */
export const skeleton_linesContainer = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

/**
 * 複数行テキストの最終行スタイル（60%幅）
 */
export const skeleton_lineLastStyle = css({
  width: '[60%]',
  height: '4',
});

/**
 * 複数行テキストの次から最後の行スタイル（80%幅）
 */
export const skeleton_lineSecondLastStyle = css({
  width: '[80%]',
  height: '4',
});

/**
 * 複数行テキストの通常行スタイル（100%幅）
 */
export const skeleton_lineNormalStyle = css({
  width: 'full',
  height: '4',
});
