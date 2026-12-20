'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';

import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

/**
 * 画面を移るたびにベルの要約を取り直す（bell.count-on-navigation）。
 * PC とスマホのヘッダーは両方描かれるので、共通の外枠に1つだけ置く。
 * 表示中のベルが無ければ（未ログイン）取得は起きない。
 */
export const RefetchNotificationsOnNavigation = () => {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    void queryClient.refetchQueries({ queryKey: notificationKeys.summary });
  }, [pathname, queryClient]);

  return null;
};
