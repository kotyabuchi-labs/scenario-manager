import { useQueryClient } from '@tanstack/react-query';

import {
  invalidateScenarioLists,
  updateScenarioFavoriteInLists,
} from '../listQuery';

import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { ScenarioCardData } from '../interface';

export const FAVORITE_ERROR_MESSAGE = 'お気に入りを保存できませんでした';

type ScenarioFavoriteOptions = Pick<
  ScenarioCardData,
  'scenarioId' | 'isFavorite'
> & {
  isLoggedIn: boolean;
  onSetFavorite: (isFavorite: boolean) => Promise<void>;
};

/** カードと詳細でお気に入りの保存、通知、一覧の更新を揃える。 */
export const useScenarioFavorite = ({
  scenarioId,
  isFavorite,
  isLoggedIn,
  onSetFavorite,
}: ScenarioFavoriteOptions) => {
  const queryClient = useQueryClient();
  const { addMessage } = useSystemMessageActions();

  return usePreferenceToggle({
    value: isFavorite,
    onToggle: async (nextValue) => {
      await onSetFavorite(nextValue);
      updateScenarioFavoriteInLists(queryClient, scenarioId, nextValue);
      void invalidateScenarioLists(queryClient);
    },
    onSaveError: () => addMessage('danger', FAVORITE_ERROR_MESSAGE),
    isLoggedIn,
    loginMessage: 'お気に入りに追加するにはログインが必要です。',
  });
};
