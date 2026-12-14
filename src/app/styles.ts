import { css } from '@/styled-system/css';

export const bodyStyle = css({
  minH: '[100vh]',
  fontFamily: 'body',
  // iOS Safari 26 は theme-color を使わず、body の背景色で上端（ステータスバーの裏）を塗る。
  // スマホのヘッダー（GlobalHeader）と同じ地にして、上端とヘッダーをつなげる
  bg: 'bg.card',
});
