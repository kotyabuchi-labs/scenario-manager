'use client';

import { useTransition } from 'react';

import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { RetryButton } from '@/components/elements/retry-button';

type RouteErrorProps = {
  message: string;
  /** サーバーから取り直す。取り直しが終わるまで、ボタンを再試行中の表示にする */
  onRetry: () => void | Promise<void>;
};

/** ルートの error.tsx で、取得に失敗したことと再試行のボタンを面の中に出す。 */
export const RouteError = ({ message, onRetry }: RouteErrorProps) => {
  const [isPending, startTransition] = useTransition();

  return (
    <BrowsePanel layout="detail">
      <div role="alert" className={styles.routeError_notice}>
        <p>{message}</p>
        <RetryButton
          variant="outline"
          status="secondary"
          onClick={() => startTransition(() => onRetry())}
          loading={isPending}
        />
      </div>
    </BrowsePanel>
  );
};
