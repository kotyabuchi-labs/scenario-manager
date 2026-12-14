'use client';

import { RouteError } from '@/components/blocks/RouteError';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError message="セッションの取得に失敗しました" onRetry={reset} />
  );
}
