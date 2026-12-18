import { defineTokens } from '@pandacss/dev';

export const durations = defineTokens.durations({
  faster: { value: '100ms' },
  fast: { value: '150ms' },
  normal: { value: '200ms' },
  slow: { value: '300ms' },
  slower: { value: '400ms' },
  slowest: { value: '500ms' },
  loading: { value: '1.5s' },
  // スマホの画面のキーボードが開き閉じする長さの目安（ダイアログの外枠をキーボードに合わせて動かす）
  keyboard: { value: '250ms' },
});
