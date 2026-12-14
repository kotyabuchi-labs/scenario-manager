import { ScenarioCardSkeleton } from './ScenarioCardSkeleton';
import { scenarioListContainer } from './styles';

import { SkeletonStatus } from '@/components/elements/skeleton';

/** 検索APIのデフォルト limit（adapter.ts）に合わせた表示件数。 */
const SKELETON_COUNT = 20;

/** シナリオ一覧の読み込み中にカードの並びを保つ。 */
export const ScenarioCardSkeletonGrid = () => (
  <SkeletonStatus label="検索中" className={scenarioListContainer}>
    {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
      /* biome-ignore lint/suspicious/noArrayIndexKey: 固定数のスケルトンを表示する。 */
      <ScenarioCardSkeleton key={index} />
    ))}
  </SkeletonStatus>
);
