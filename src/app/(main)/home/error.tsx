'use client';

import * as styles from './styles';

import { RouteError } from '@/components/blocks/RouteError';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';

export default function ErrorPage({
  retry,
}: {
  error: unknown;
  /** サーバーから取り直す（境界の状態だけを戻す reset では、同じ失敗を描き直す） */
  retry: () => void;
}) {
  return (
    <>
      <h1 className={styles.srOnly}>ホーム</h1>
      <RouteError message={VIEWER_UNAVAILABLE_MESSAGE} onRetry={retry} />
    </>
  );
}
