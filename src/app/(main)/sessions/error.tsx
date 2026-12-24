'use client';

import { RouteError } from '@/components/blocks/RouteError';

export default function ErrorPage({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <RouteError message="セッションの取得に失敗しました" onRetry={retry} />
  );
}
