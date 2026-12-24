import { ArrowClockwise } from '@phosphor-icons/react/ssr';

import { Button } from '../button/button';

import type { ComponentProps } from 'react';

type RetryButtonProps = Omit<
  ComponentProps<typeof Button>,
  'children' | 'prefix' | 'loadingText' | 'asChild'
>;

/** 取得に失敗したときの再試行ボタン。取り直している間は loading を渡す。 */
export const RetryButton = ({ size = 'sm', ...props }: RetryButtonProps) => (
  <Button
    type="button"
    {...props}
    size={size}
    prefix={<ArrowClockwise aria-hidden="true" />}
    loadingText="再取得中..."
  >
    再試行
  </Button>
);

export type { RetryButtonProps };
