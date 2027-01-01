'use client';

import { useTransition } from 'react';

import { DeletionLogHeader } from './_components/DeletionLogHeader';
import * as styles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { RetryButton } from '@/components/elements/retry-button';

export default function ErrorPage({
  retry,
}: {
  error: unknown;
  /** サーバーから取り直す（境界の状態だけを戻す reset では、同じ失敗を描き直す） */
  retry: () => void;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className={styles.shell}>
      <BrowsePanel layout="list">
        <div className={styles.content}>
          <DeletionLogHeader />
          <div role="alert" className={styles.notice}>
            <p>削除の記録を取得できませんでした</p>
            <RetryButton
              variant="outline"
              status="secondary"
              onClick={() => startTransition(() => retry())}
              loading={isPending}
            />
          </div>
        </div>
      </BrowsePanel>
    </div>
  );
}
