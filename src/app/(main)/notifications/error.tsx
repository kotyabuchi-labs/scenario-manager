'use client';

import { RouteError } from '@/components/blocks/RouteError';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError message="通知の取得に失敗しました" onRetry={reset} />;
}
