'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import * as styles from './styles';

import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

/**
 * 画面を見ている間に届いたプッシュ通知を、ヘッダーの件数で知らせる（settings.push.while-viewing）。
 * 返事をすると、public/sw.js は OS の通知を出さないので、読み上げでも届いたことを伝える。ベルの無い画面では置かず、OS の通知に任せる。
 */
export const PushMessageListener = () => {
  const queryClient = useQueryClient();
  const [receivedCount, setReceivedCount] = useState(0);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'push-received') return;
      event.ports[0]?.postMessage('shown');
      setReceivedCount((count) => count + 1);
      void queryClient.refetchQueries({ queryKey: notificationKeys.summary });
    };
    serviceWorker.addEventListener('message', handleMessage);
    // addEventListener で受け取るときは、自分で受け取りを始める
    serviceWorker.startMessages();
    return () => serviceWorker.removeEventListener('message', handleMessage);
  }, [queryClient]);

  return (
    <p aria-live="polite" className={styles.pushMessageListener_notice}>
      {/* 続けて届いても読み上げられるよう、届いた数で文を変える */}
      {receivedCount > 0 && `新しい通知が${receivedCount}件届きました`}
    </p>
  );
};
