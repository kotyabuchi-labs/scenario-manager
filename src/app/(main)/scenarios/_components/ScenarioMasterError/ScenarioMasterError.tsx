'use client';

import { useRouter } from 'next/navigation';

import { RouteError } from '@/components/blocks/RouteError';

/** 絞り込みに使うシステムかタグを取得できなかったときに、一覧の代わりに出す知らせと再試行。 */
export const ScenarioMasterError = () => {
  const router = useRouter();

  return (
    <RouteError
      message="システムとタグの一覧を取得できませんでした"
      onRetry={() => router.refresh()}
    />
  );
};
