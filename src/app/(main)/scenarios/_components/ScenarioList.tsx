import {
  ArrowCounterClockwise,
  MagnifyingGlassMinus,
  Plus,
} from '@phosphor-icons/react/ssr';

import { ScenarioCard } from './ScenarioCard';
import { ScenarioCardSkeletonGrid } from './ScenarioCardSkeletonGrid';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';

import type { ScenarioListProps } from '../interface';

type ScenarioListWithActionsProps = ScenarioListProps & {
  /** 出しているカードを残したまま取得している */
  isFetching?: boolean;
  onReset?: () => void;
  /** 未ログインで個人の分類がURLに指定されている空状態 */
  requiresLogin?: boolean;
  onRequireLogin?: () => void;
};

export const ScenarioList = ({
  scenarios,
  isLoading,
  isFetching = false,
  onReset,
  requiresLogin = false,
  onRequireLogin,
  listHref,
}: ScenarioListWithActionsProps) => {
  if (isLoading) {
    return <ScenarioCardSkeletonGrid />;
  }

  if (scenarios.length === 0) {
    return (
      <div className={styles.scenarioListEmpty}>
        {/* アイコン（円形フレーム内） */}
        <div className={styles.scenarioListEmptyIconFrame}>
          <MagnifyingGlassMinus className={styles.scenarioListEmptyIcon} />
        </div>

        {/* タイトル */}
        <span className={styles.scenarioListEmptyText}>
          条件に一致するシナリオが見つかりませんでした
        </span>

        {/* サブテキスト */}
        <span className={styles.scenarioListEmptySubtext}>
          {requiresLogin
            ? 'ログインするとお気に入りやプレイ記録で絞り込めます'
            : '検索条件を変更するか、新しいシナリオを登録してみませんか？'}
        </span>

        {/* アクションボタン */}
        <div className={styles.scenarioListEmptyActions}>
          <Button
            variant="outline"
            status="secondary"
            size="sm"
            onClick={onReset}
          >
            <ArrowCounterClockwise size={14} />
            条件をリセット
          </Button>
          {requiresLogin ? (
            <Button status="primary" size="md" onClick={onRequireLogin}>
              ログイン
            </Button>
          ) : (
            <LinkButton href="/scenarios/new" status="primary" size="md">
              <Plus size={16} />
              シナリオを登録する
            </LinkButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.scenarioListContainer} aria-busy={isFetching}>
      {scenarios.map((scenario) => (
        <ScenarioCard
          key={scenario.scenarioId}
          scenario={scenario}
          listHref={listHref}
        />
      ))}
    </div>
  );
};
