'use client';

import { useTransition } from 'react';

import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { RetryButton } from '@/components/elements/retry-button';

type RouteErrorProps = {
  message: string;
  /** Next の error.tsx が受け取る retry（サーバーから取り直して描き直す） */
  onRetry: () => void;
  /** 呼び出し側で再試行の結果を待っているか */
  pending?: boolean;
};

/** ルートの error.tsx で、取得に失敗したことと再試行のボタンを面の中に出す。 */
export const RouteError = ({
  message,
  onRetry,
  pending = false,
}: RouteErrorProps) => {
  const [isRetrying, startTransition] = useTransition();

  return (
    <BrowsePanel layout="detail">
      <div role="alert" className={styles.routeError_notice}>
        <p>{message}</p>
        <RetryButton
          variant="outline"
          status="secondary"
          onClick={() => startTransition(onRetry)}
          loading={isRetrying || pending}
        />
      </div>
    </BrowsePanel>
  );
};
