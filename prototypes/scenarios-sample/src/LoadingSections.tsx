import { Megaphone } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import Link from './shims/link';

import * as panelStyles from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/styles';
import * as styles from '@/app/(main)/scenarios/[id]/_components/styles';
import { ReviewCardSkeleton } from '@/components/blocks/ReviewCard';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';
import { formatPlayerCount, formatPlaytime } from '@/lib/formatters';
import { underlineLabelOnDark } from '@/styles/interaction';

import type { ScenarioSummary } from './scenarioDetailQuery';

/** 「お気に入り」「プレイ済み」のボタンと同じ幅 */
const PREFERENCE_BUTTON_WIDTH = 134;

/** 自分の記録が届くまでの操作欄。募集の入口は先に押せる */
export const LoadingActions = ({
  scenarioId,
  hasDistribution,
  canEdit,
}: {
  scenarioId: string;
  hasDistribution: boolean;
  canEdit: boolean;
}) => (
  <div className={panelStyles.actions}>
    <div className={panelStyles.actions_controls}>
      <Button asChild size="md">
        <Link href={`/sessions/new?scenarioId=${scenarioId}`} className="group">
          <Megaphone size={18} aria-hidden />
          <span className={underlineLabelOnDark}>このシナリオで募集する</span>
        </Link>
      </Button>
      {[
        PREFERENCE_BUTTON_WIDTH,
        PREFERENCE_BUTTON_WIDTH,
        ...(canEdit ? [92] : []),
        ...(hasDistribution ? [50] : []),
      ].map((width, index) => (
        <Skeleton
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びが変わらない
          key={index}
          variant="rectangle"
          width={width}
          height="var(--sizes-control-md)"
          withA11y={false}
        />
      ))}
    </div>
  </div>
);

const UNSET_STAT = '—';

/** 人数と時間は先に出し、評価とプレイ済みの人数だけを待つ */
export const LoadingStats = ({ scenario }: { scenario: ScenarioSummary }) => {
  const { minPlayer, maxPlayer, minPlaytime, maxPlaytime } = scenario;
  const stats = {
    プレイ人数:
      isNil(minPlayer) && isNil(maxPlayer)
        ? UNSET_STAT
        : formatPlayerCount(minPlayer, maxPlayer),
    想定時間:
      isNil(minPlaytime) && isNil(maxPlaytime)
        ? UNSET_STAT
        : formatPlaytime(minPlaytime, maxPlaytime),
    平均評価: <Skeleton width={40} height="1lh" withA11y={false} />,
    プレイ済み: <Skeleton width={40} height="1lh" withA11y={false} />,
  };
  return (
    <dl className={panelStyles.stats}>
      {Object.entries(stats).map(([label, value]) => (
        <Card key={label} className={panelStyles.stats_card} padding="none">
          <dt className={panelStyles.stats_label}>{label}</dt>
          <dd className={panelStyles.stats_value}>{value}</dd>
        </Card>
      ))}
    </dl>
  );
};

export const LoadingReviews = ({ headingId }: { headingId: string }) => (
  <div className={styles.reviewSection}>
    <div className={styles.reviewSection_header}>
      <div className={styles.reviewSection_heading}>
        <h2 id={headingId} className={styles.reviewSection_title}>
          レビュー
        </h2>
      </div>
      <div className={styles.reviewSection_controls}>
        <Skeleton
          variant="rectangle"
          width={128}
          height="var(--sizes-control-md)"
          withA11y={false}
        />
        <Skeleton width={160} height={20} withA11y={false} />
      </div>
    </div>
    <SkeletonStatus label="シナリオの詳細を読み込み中">
      <ReviewCardSkeleton showAuthor />
    </SkeletonStatus>
  </div>
);

export const LoadingRows = ({
  headingId,
  title,
}: {
  headingId: string;
  title: string;
}) => (
  <div className={styles.section}>
    <h2 id={headingId} className={styles.section_title}>
      {title}
    </h2>
    <Card className={styles.relatedCard} padding="sm" radius="md">
      <Skeleton variant="rectangle" width={56} height={56} withA11y={false} />
      <div className={styles.sessionRow_info}>
        <Skeleton width="75%" height={20} withA11y={false} />
        <Skeleton width="60%" height={16} withA11y={false} />
      </div>
    </Card>
  </div>
);
