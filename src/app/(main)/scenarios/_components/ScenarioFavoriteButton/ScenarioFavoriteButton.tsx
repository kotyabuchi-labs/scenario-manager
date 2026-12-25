'use client';

import { Heart } from '@phosphor-icons/react/ssr';

import { setFavoriteForCurrentUserAction } from '../../[id]/actions';
import { useScenarioFavorite } from '../useScenarioFavorite';
import * as styles from './styles';

import { useAuth } from '@/context';

import type { ScenarioCardData } from '../../interface';

type ScenarioFavoriteButtonProps = Pick<
  ScenarioCardData,
  'scenarioId' | 'name'
> & { isFavorite: boolean };

/** カードに表示するお気に入りの切り替えボタン。 */
export const ScenarioFavoriteButton = ({
  scenarioId,
  name,
  isFavorite,
}: ScenarioFavoriteButtonProps) => {
  const { isAuthenticated } = useAuth();
  const favorite = useScenarioFavorite({
    scenarioId,
    isFavorite,
    isLoggedIn: isAuthenticated,
    onSetFavorite: (nextValue) =>
      setFavoriteForCurrentUserAction(scenarioId, nextValue),
  });

  return (
    <button
      type="button"
      className={styles.cardFavoriteButton}
      aria-pressed={favorite.pressed}
      aria-label={`「${name}」をお気に入り`}
      aria-busy={favorite.isPending}
      aria-disabled={favorite.isPending}
      onClick={favorite.toggle}
    >
      <Heart
        className={styles.cardFavoriteIcon}
        weight={favorite.pressed ? 'fill' : 'regular'}
        aria-hidden
      />
    </button>
  );
};

export type { ScenarioFavoriteButtonProps };
