import { useQueryClient } from '@tanstack/react-query';

import {
  FAVORITE_ERROR_MESSAGE,
  FAVORITE_UNKNOWN_MESSAGE,
} from '../[id]/messages';
import {
  invalidateScenarioLists,
  updateScenarioFavoriteInLists,
} from '../listQuery';

import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';
import type { ScenarioCardData } from '../interface';

type ScenarioFavoriteOptions = Pick<ScenarioCardData, 'scenarioId'> & {
  isFavorite: boolean;
  isLoggedIn: boolean;
  onSetFavorite: (isFavorite: boolean) => Promise<Result<void, SaveFailure>>;
};

/** カードと詳細でお気に入りの保存、通知、一覧の更新を揃える。 */
export const useScenarioFavorite = ({
  scenarioId,
  isFavorite,
  isLoggedIn,
  onSetFavorite,
}: ScenarioFavoriteOptions) => {
  const queryClient = useQueryClient();

  return usePreferenceToggle({
    operation: `favorite:${scenarioId}`,
    value: isFavorite,
    onToggle: (nextValue) => onSetFavorite(nextValue),
    onSaved: (savedValue) => {
      updateScenarioFavoriteInLists(queryClient, scenarioId, savedValue);
      void invalidateScenarioLists(queryClient);
    },
    errorMessage: FAVORITE_ERROR_MESSAGE,
    unknownMessage: FAVORITE_UNKNOWN_MESSAGE,
    isLoggedIn,
    loginMessage: 'お気に入りに追加するにはログインが必要です。',
  });
};
