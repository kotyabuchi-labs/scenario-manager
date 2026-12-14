'use client';

import { RouteError } from '@/components/blocks/RouteError';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      message="公開プロフィールの取得に失敗しました"
      onRetry={reset}
    />
  );
}
