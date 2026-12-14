import { defineTokens } from '@pandacss/dev';

export const easings = defineTokens.easings({
  pulse: { value: 'cubic-bezier(0.4, 0.0, 0.6, 1.0)' },
  default: { value: 'cubic-bezier(0.2, 0.0, 0, 1.0)' },
  'ease-out': { value: 'cubic-bezier(0.0, 0.0, 0.2, 1.0)' },
  'ease-in-out': { value: 'cubic-bezier(0.4, 0.0, 0.2, 1.0)' },
  'ease-in-out-cubic': { value: 'cubic-bezier(0.645, 0.045, 0.355, 1)' },
  // 勢いよく動き出して、ゆっくり止まる（下のナビの選択の印が滑る・タブが伸び縮みする）
  glide: { value: 'cubic-bezier(0.3, 0.7, 0.2, 1)' },
  // CSS キーワードの曲線を使う既存のアニメーションとトランジション
  standardIn: { value: 'ease-in' },
  standardOut: { value: 'ease-out' },
});
