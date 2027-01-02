import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { listChannelGuildsAction } from '../../actions';
import { CHANNEL_GUILDS_FAILED_MESSAGE } from '../../messages';

import { saveFailureMessage, settleSave } from '@/lib/saveFailureMessage';

import type { ChannelGuilds } from '../../../interface';

type ChannelGuildsState = {
  /** 最後に取得できた候補 */
  channelGuilds?: ChannelGuilds;
  /** 最後の取得に失敗したときの文 */
  errorMessage?: string;
};

/**
 * チャンネルの作成先の候補。Discord で Bot を追加して戻ってきたら、取得し直す。
 * 取得に失敗しても先に取れた候補は使え、取得し直している間は前の結果を出しておく
 */
export const useChannelGuilds = (
  sessionId: string,
  /** 何回目に開いたか。開き直したら、前の結果を使わない */
  visit: number,
  isOpen: boolean,
) => {
  const queryClient = useQueryClient();
  const { data, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: ['session-channel-guilds', sessionId, visit],
    queryFn: async ({ queryKey }): Promise<ChannelGuildsState> => {
      const result = await settleSave(listChannelGuildsAction(sessionId));
      if (result?.success) return { channelGuilds: result.data };
      const errorMessage = isNil(result)
        ? CHANNEL_GUILDS_FAILED_MESSAGE
        : saveFailureMessage(CHANNEL_GUILDS_FAILED_MESSAGE, result.error);
      const previous = queryClient.getQueryData<ChannelGuildsState>(queryKey);
      return { ...previous, errorMessage };
    },
    enabled: isOpen,
    gcTime: 0,
    structuralSharing: false,
    refetchOnWindowFocus: 'always',
  });
  return {
    channelGuilds: data?.channelGuilds,
    errorMessage: data?.errorMessage,
    /** 結果が届いた時刻。同じ文でも、届くたびに読み上げ直すために使う */
    updatedAt: dataUpdatedAt,
    isFetching,
    reload: () => refetch(),
  };
};
