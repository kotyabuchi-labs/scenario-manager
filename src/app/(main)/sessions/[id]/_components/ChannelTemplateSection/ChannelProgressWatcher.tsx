'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { getChannelProgressAction } from '../../actions';
import { CHECK_INTERVAL_MS } from './checkInterval';

import type { ChannelProgress } from '../../../interface';

type ChannelProgressWatcherProps = {
  sessionId: string;
  /** 終わるのを待っている処理 */
  waitingFor: Extract<ChannelProgress, 'creating' | 'deleting'>;
};

const CHECKS_PER_MINUTE = (60 * 1000) / CHECK_INTERVAL_MS;
const MAX_CHECKS = {
  // 作成中と見なすのは、始めてから20分まで（DB の get_session_channel_template の条件）
  creating: 20 * CHECKS_PER_MINUTE,
  // Bot は10分であきらめるので、余裕を見る
  deleting: 12 * CHECKS_PER_MINUTE,
};

/** 作成か削除が終わるか止まるまで確かめ続け、変わったら画面を取り直す。進んでいる間だけ置く */
export const ChannelProgressWatcher = ({
  sessionId,
  waitingFor,
}: ChannelProgressWatcherProps) => {
  const router = useRouter();
  const { data: progress } = useQuery({
    queryKey: ['session-channel-progress', sessionId, waitingFor],
    queryFn: async () => {
      const result = await getChannelProgressAction(sessionId);
      if (!result.success) throw result.error;
      return result.data;
    },
    // 次に作成か削除をしたとき、前の結果を使わない
    gcTime: 0,
    retry: false,
    // 画面を隠している間は止まり、戻ったらすぐに確かめる
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) =>
      (isNil(state.data) || state.data === waitingFor) &&
      state.dataUpdateCount + state.errorUpdateCount < MAX_CHECKS[waitingFor] &&
      CHECK_INTERVAL_MS,
  });
  const isFinished = !isNil(progress) && progress !== waitingFor;

  useEffect(() => {
    if (isFinished) router.refresh();
  }, [isFinished, router]);

  return null;
};
