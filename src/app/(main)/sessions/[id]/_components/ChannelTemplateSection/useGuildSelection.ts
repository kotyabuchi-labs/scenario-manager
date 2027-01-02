import { useState } from 'react';
import { isNil } from 'ramda';

import type { GuildChoice } from '@/workers/discord-bot/channels/types';

/**
 * 作成先に選んだサーバー。最初に並んだとき、作成できるサーバーが1つだけならそれを選ぶ。
 * 取得し直しで作成できなくなったら選択を外し、ほかのサーバーには移さない
 */
export const useGuildSelection = (guilds: readonly GuildChoice[]) => {
  /** undefined はまだ並んでいない、null は選んでいない */
  const [chosenId, setChosenId] = useState<string | null>();
  const available = guilds.filter(({ canManage }) => canManage);
  const selected = available.find(({ guildId }) => guildId === chosenId);

  if (chosenId === undefined && available.length > 0) {
    const [first, ...others] = available;
    setChosenId(others.length === 0 ? (first?.guildId ?? null) : null);
  } else if (!isNil(chosenId) && isNil(selected)) {
    setChosenId(null);
  }

  return {
    selected,
    select: (guildId: string) => setChosenId(guildId),
    reset: () => setChosenId(undefined),
  };
};
