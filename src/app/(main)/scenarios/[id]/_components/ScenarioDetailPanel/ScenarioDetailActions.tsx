'use client';

import {
  ArrowSquareOut,
  CheckCircle,
  Heart,
  Megaphone,
  PencilSimple,
  Warning,
} from '@phosphor-icons/react/ssr';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { isNil } from 'ramda';

import { useScenarioFavorite } from '../../../_components/useScenarioFavorite';
import { invalidateScenarioLists } from '../../../listQuery';
import { PLAYED_ERROR_MESSAGE, PLAYED_UNKNOWN_MESSAGE } from '../../messages';
import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';
import { underlineLabel, underlineLabelOnDark } from '@/styles/interaction';

import type { MouseEvent } from 'react';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';

type ScenarioDetailActionsProps = {
  scenarioId: string;
  isLoggedIn: boolean;
  canEdit: boolean;
  /** お気に入りとプレイ済みは、自分の記録を読み込めなかったときは null */
  isFavorite: boolean | null;
  isPlayed: boolean | null;
  distributeUrl?: string | null;
  onSetFavorite: (isFavorite: boolean) => Promise<Result<void, SaveFailure>>;
  onSetPlayed: (isPlayed: boolean) => Promise<Result<void, SaveFailure>>;
};

const ACTION_ICON_SIZE = 18;

/** 募集リンクと、閲覧者ごとのシナリオ操作を表示する。 */
export const ScenarioDetailActions = ({
  scenarioId,
  isLoggedIn,
  canEdit,
  isFavorite,
  isPlayed,
  distributeUrl,
  onSetFavorite,
  onSetPlayed,
}: ScenarioDetailActionsProps) => {
  // 未選択に見せると、押したときに逆の状態を保存してしまうので、ボタンを隠す
  const isPreferenceUnknown = isNil(isFavorite) || isNil(isPlayed);
  const openAuthPrompt = useAuthPrompt();
  const queryClient = useQueryClient();
  const favorite = useScenarioFavorite({
    scenarioId,
    isFavorite: isFavorite ?? false,
    isLoggedIn,
    onSetFavorite,
  });
  const played = usePreferenceToggle({
    operation: `played:${scenarioId}`,
    value: isPlayed ?? false,
    onToggle: (nextValue) => onSetPlayed(nextValue),
    onSaved: () => void invalidateScenarioLists(queryClient),
    errorMessage: PLAYED_ERROR_MESSAGE,
    unknownMessage: PLAYED_UNKNOWN_MESSAGE,
    isLoggedIn,
    loginMessage: 'プレイ済みにするにはログインが必要です。',
  });

  const sessionHref = `/sessions/new?scenarioId=${scenarioId}` as const;
  const handleCreateSession = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isLoggedIn) return;
    event.preventDefault();
    openAuthPrompt({
      message: 'セッションを作成するにはログインが必要です。',
      returnTo: sessionHref,
    });
  };

  return (
    <div className={styles.actions}>
      <div className={styles.actions_controls}>
        <Button asChild size="md">
          <Link
            href={sessionHref}
            onClick={handleCreateSession}
            className="group"
          >
            <Megaphone size={ACTION_ICON_SIZE} aria-hidden />
            <span className={underlineLabelOnDark}>このシナリオで募集する</span>
          </Link>
        </Button>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="md"
          className="group"
          hidden={isPreferenceUnknown}
          aria-pressed={favorite.pressed}
          aria-busy={favorite.isPending}
          // 保存中もフォーカスを外さない（二重実行は usePreferenceToggle が防ぐ）
          aria-disabled={favorite.isPending}
          onClick={favorite.toggle}
        >
          <Heart
            size={ACTION_ICON_SIZE}
            weight={favorite.pressed ? 'fill' : 'regular'}
            aria-hidden
          />
          <span className={underlineLabel}>お気に入り</span>
        </Button>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="md"
          className="group"
          hidden={isPreferenceUnknown}
          aria-pressed={played.pressed}
          aria-busy={played.isPending}
          aria-disabled={played.isPending}
          onClick={played.toggle}
        >
          <CheckCircle
            size={ACTION_ICON_SIZE}
            weight={played.pressed ? 'fill' : 'regular'}
            aria-hidden
          />
          <span className={underlineLabel}>プレイ済み</span>
        </Button>
        {canEdit ? (
          <Button asChild variant="subtle" status="secondary" size="md">
            <Link href={`/scenarios/${scenarioId}/edit`} className="group">
              <PencilSimple size={ACTION_ICON_SIZE} aria-hidden />
              <span className={underlineLabel}>編集</span>
            </Link>
          </Button>
        ) : null}
        {distributeUrl && (
          <IconButton asChild variant="subtle" status="secondary" size="md">
            <a
              href={distributeUrl}
              aria-label="配布ページを開く"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ArrowSquareOut size={ACTION_ICON_SIZE} aria-hidden />
            </a>
          </IconButton>
        )}
      </div>
      {isPreferenceUnknown ? (
        <p className={styles.actions_loadError}>
          <Warning size={14} aria-hidden="true" />
          お気に入りとプレイ済みを読み込めませんでした
        </p>
      ) : null}
    </div>
  );
};

export type { ScenarioDetailActionsProps };
