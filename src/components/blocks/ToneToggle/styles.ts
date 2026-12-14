import { css } from '@/styled-system/css';

export const root = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
});

// スマホのヘッダーは幅に余裕がないため、アイコンは md 以上だけ出す
export const icon = css({
  display: 'none',
  md: { display: 'block' },
  flexShrink: '0',
  color: 'text.secondary',
});

// いちばん長い名前（「クリーム＋紺」）が切れない幅
export const select = css({
  w: '40',
});
