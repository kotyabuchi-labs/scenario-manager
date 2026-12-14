import { skeletonStatus_label } from './styles';

import type { PropsWithChildren } from 'react';

type SkeletonStatusProps = PropsWithChildren<{
  label: string;
  className?: string | undefined;
}>;

/** 見た目の形をひとまとめにし、読み込み状態を文で通知する。 */
export const SkeletonStatus = ({
  label,
  className,
  children,
}: SkeletonStatusProps) => (
  // biome-ignore lint/a11y/useSemanticElements: カードなどのフローコンテンツを含む読み込み状態を通知する。
  <div role="status" aria-label={label}>
    <span className={skeletonStatus_label}>{label}</span>
    <div className={className} aria-hidden="true" inert>
      {children}
    </div>
  </div>
);
