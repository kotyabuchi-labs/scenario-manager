'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { isDeletingChannelsAction } from '../../actions';

type ChannelDeletionWatcherProps = { sessionId: string };

const CHECK_INTERVAL_MS = 5000;
// Bot は10分であきらめるので、余裕を見て12分で確かめるのをやめる
const MAX_CHECKS = (12 * 60 * 1000) / CHECK_INTERVAL_MS;

/** 削除が終わるか止まるまで確かめ続け、変わったら画面を取り直す。削除中の間だけ置く */
export const ChannelDeletionWatcher = ({
  sessionId,
}: ChannelDeletionWatcherProps) => {
  const router = useRouter();
  const { data: isDeleting } = useQuery({
    queryKey: ['session-channel-deletion', sessionId],
    queryFn: async () => {
      const result = await isDeletingChannelsAction(sessionId);
      if (!result.success) throw result.error;
      return result.data;
    },
    // 次に削除したとき、前の結果を使わない
    gcTime: 0,
    retry: false,
    // 画面を隠している間は止まり、戻ったらすぐに確かめる
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) =>
      state.data !== false &&
      state.dataUpdateCount + state.errorUpdateCount < MAX_CHECKS &&
      CHECK_INTERVAL_MS,
  });

  useEffect(() => {
    if (isDeleting === false) router.refresh();
  }, [isDeleting, router]);

  return null;
};
