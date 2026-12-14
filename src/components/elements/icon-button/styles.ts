import { css, cx } from '@/styled-system/css';

const squareButton = css({
  aspectRatio: 'square',
  px: '0',
});

export const iconButtonClassName = (className?: string) =>
  cx(squareButton, className);
