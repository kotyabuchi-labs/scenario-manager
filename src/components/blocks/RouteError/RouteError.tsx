'use client';

import { useTransition } from 'react';

import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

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
        <Button
          type="button"
          variant="outline"
          status="secondary"
          size="sm"
          onClick={() => startTransition(() => onRetry())}
          loading={isPending}
        >
          再試行
        </Button>
      </div>
    </BrowsePanel>
  );
};
