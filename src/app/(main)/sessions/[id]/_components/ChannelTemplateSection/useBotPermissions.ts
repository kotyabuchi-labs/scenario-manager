import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { checkBotPermissionsAction } from '../../actions';

import { settleSave } from '@/lib/saveFailureMessage';

import type { BotPermissionCheck } from '@/workers/discord-bot/channels/types';

type BotPermissionsState = {
  /** 足りない権限。足りているか、確かめられなければ無い */
  shortage: BotPermissionCheck | undefined;
  /** 足りていると確かめられたか */
  isComplete: boolean;
  /** 前に足りなかったものを確かめ直した結果か */
  isRechecked: boolean;
};

/**
 * 選んだサーバーで、Bot の権限が足りているか。サーバーごとに確かめ、選んでいるサーバーの結果だけを返す。
 * 足りないときは、Discord で権限を追加して戻ってきたら確かめ直す
 */
export const useBotPermissions = (
  sessionId: string,
  /** 何回目に開いたか。開き直したら、前の結果を使わない */
  visit: number,
  /** 選んだサーバー。選んでいなければ undefined */
  guildId: string | undefined,
) => {
  const queryClient = useQueryClient();
  const { data, isFetching } = useQuery({
    queryKey: ['session-bot-permissions', sessionId, visit, guildId],
    queryFn: async ({ queryKey }): Promise<BotPermissionsState> => {
      const result = await settleSave(
        checkBotPermissionsAction(sessionId, guildId ?? ''),
      );
      const previous = queryClient.getQueryData<BotPermissionsState>(queryKey);
      const checked = result?.success ? result.data : undefined;
      const isComplete = checked?.missing.length === 0;
      return {
        // 確かめられなければ作成を止めない。足りなければ、作成のときに Bot が断る
        shortage: isComplete ? undefined : checked,
        isComplete,
        isRechecked: !isNil(previous?.shortage),
      };
    },
    enabled: !isNil(guildId),
    gcTime: 0,
    structuralSharing: false,
    refetchOnWindowFocus: ({ state }) =>
      isNil(state.data?.shortage) ? false : 'always',
  });
  return {
    shortage: data?.shortage,
    isComplete: data?.isComplete ?? false,
    isRechecked: data?.isRechecked ?? false,
    isChecking: isFetching,
  };
};
