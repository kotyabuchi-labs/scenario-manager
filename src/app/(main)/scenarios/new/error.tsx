'use client';

import { RouteError } from '@/components/blocks/RouteError';

export default function ErrorPage({
  retry,
}: {
  error: unknown;
  /** サーバーから取り直す（境界の状態だけを戻す reset では、同じ失敗を描き直す） */
  retry: () => void;
}) {
  return (
    <RouteError
      message="システムとタグの一覧を取得できませんでした"
      onRetry={retry}
    />
  );
}
