'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { RouteError } from '@/components/blocks/RouteError';

/** 操作する権限があるかを確認できなかったことと、確認し直すボタンを表示する。 */
export const PermissionCheckError = () => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <RouteError
      message="権限を確認できませんでした。時間をおいて再度お試しください"
      onRetry={() => startTransition(() => router.refresh())}
      pending={isPending}
    />
  );
};
