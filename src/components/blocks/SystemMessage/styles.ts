import { css } from '@/styled-system/css';

export const container = css({
  position: 'fixed',
  top: '0',
  left: '[50%]',
  transform: 'translateX(-50%)',
  // biome-ignore lint/plugin: 通知の層を sticky（100）より上、固定操作（1100）より下に保つ。
  zIndex: '[1000]',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  p: '4',
  w: 'full',
  maxW: 'contentWidth.standard',
  pointerEvents: 'none',
  '& > *': {
    pointerEvents: 'auto',
    animation:
      '[slideInFromTop var(--durations-slow) var(--easings-standard-out)]',
  },
});
