import { SCENARIO_DETAIL_SECTION_IDS } from '../sections';
import * as panelStyles from './ScenarioDetailPanel/styles';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { mobileToc } from '@/components/blocks/BrowsePanel/tocStyles';
import { ReviewCardSkeleton } from '@/components/blocks/ReviewCard';
import * as tocStyles from '@/components/blocks/SectionToc/styles';
import { Card } from '@/components/elements/card/card';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const STAT_KEYS = ['players', 'duration', 'rating', 'played'];
const INFO_KEYS = ['system', 'handout', 'distribution', 'author', 'registered'];
const TOC_KEYS = Object.values(SCENARIO_DETAIL_SECTION_IDS);
const ACTION_WIDTHS = {
  recruit: 218,
  favorite: 134,
  played: 134,
  distribute: 50,
};

/** シナリオ詳細の画像、操作、本文と目次の位置を読み込み中も確保する。 */
export const ScenarioDetailSkeleton = () => (
  <SkeletonStatus label="シナリオの詳細を読み込み中">
    <BrowsePanel layout="detail" detailLayout="withToc">
      <div className={mobileToc} data-browse-panel-detail-toc>
        <Skeleton
          variant="rectangle"
          width={78}
          height="var(--sizes-control-sm)"
          withA11y={false}
        />
      </div>
      <article className={panelStyles.article}>
        <header className={panelStyles.hero}>
          <div className={panelStyles.hero_media}>
            <Skeleton
              variant="rectangle"
              className={panelStyles.hero_loadingMedia}
              height="100%"
              withA11y={false}
            />
            <div className={panelStyles.hero_loadingSystem}>
              <Skeleton
                variant="rectangle"
                width={128}
                height="var(--sizes-6)"
                withA11y={false}
              />
            </div>
          </div>
          <div className={panelStyles.hero_heading}>
            <Skeleton width="75%" height={36} withA11y={false} />
            <Skeleton width="48%" height={20} withA11y={false} />
          </div>
          <div className={panelStyles.actions_controls}>
            {Object.entries(ACTION_WIDTHS).map(([key, width]) => (
              <Skeleton
                key={key}
                variant="rectangle"
                width={width}
                height="var(--sizes-control-md)"
                withA11y={false}
              />
            ))}
          </div>
        </header>

        <div className={panelStyles.stats}>
          {STAT_KEYS.map((key) => (
            <Card key={key} className={panelStyles.stats_card} padding="none">
              <Skeleton width={64} height={20} withA11y={false} />
              <Skeleton width={52} height={28} withA11y={false} />
            </Card>
          ))}
        </div>

        <section className={panelStyles.sectionContent}>
          <Skeleton width={56} height={28} withA11y={false} />
          <Skeleton lines={2} withA11y={false} />
        </section>
        <hr className={panelStyles.divider} />

        <section className={panelStyles.sectionContent}>
          <Skeleton width={80} height={28} withA11y={false} />
          <div className={panelStyles.basicInfo}>
            {INFO_KEYS.map((key) => (
              <div key={key} className={panelStyles.basicInfo_tile}>
                <Skeleton width={64} height={16} withA11y={false} />
                <Skeleton width="65%" height={22} withA11y={false} />
              </div>
            ))}
          </div>
        </section>

        <section className={panelStyles.sectionContent}>
          <Skeleton width={48} height={28} withA11y={false} />
          <div className={panelStyles.tagList}>
            <Skeleton
              variant="circle"
              width={64}
              height={24}
              withA11y={false}
            />
            <Skeleton
              variant="circle"
              width={80}
              height={24}
              withA11y={false}
            />
          </div>
        </section>
        <hr className={panelStyles.divider} />

        <section className={styles.reviewSection}>
          <div className={styles.reviewSection_header}>
            <div className={styles.reviewSection_heading}>
              <Skeleton width={80} height={28} withA11y={false} />
              <Skeleton
                variant="circle"
                width={24}
                height={20}
                withA11y={false}
              />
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
          <ReviewCardSkeleton showAuthor />
        </section>

        <section className={styles.section}>
          <Skeleton width={144} height={28} withA11y={false} />
          <Card className={styles.relatedCard} padding="sm" radius="md">
            <Skeleton
              variant="rectangle"
              width={56}
              height={56}
              withA11y={false}
            />
            <div className={styles.sessionRow_info}>
              <Skeleton width="75%" height={20} withA11y={false} />
              <Skeleton width="60%" height={16} withA11y={false} />
            </div>
            <Skeleton
              variant="circle"
              width={64}
              height={24}
              withA11y={false}
            />
          </Card>
        </section>

        <section className={styles.section}>
          <Skeleton width={100} height={28} withA11y={false} />
          <Card className={styles.relatedCard} padding="sm" radius="md">
            <div className={styles.videoRow_thumbnail}>
              <Skeleton variant="rectangle" height="100%" withA11y={false} />
            </div>
            <div className={styles.videoRow_info}>
              <Skeleton width="64%" height={16} withA11y={false} />
              <div className={styles.videoRow_meta}>
                <Skeleton width="44%" height={16} withA11y={false} />
              </div>
            </div>
          </Card>
        </section>
      </article>

      <div className={panelStyles.aside} data-browse-panel-detail-aside>
        <div>
          <div className={panelStyles.aside_tocTitle}>
            <Skeleton width={32} height={20} withA11y={false} />
          </div>
          <div className={tocStyles.nav({ orientation: 'vertical' })}>
            {TOC_KEYS.map((key) => (
              <div key={key} className={tocStyles.rowItem({ progress: false })}>
                <Skeleton width={96} height={20} withA11y={false} />
              </div>
            ))}
          </div>
        </div>
        <Card
          className={panelStyles.nextSession}
          overflow="visible"
          padding="none"
        >
          <Skeleton width={68} height={20} withA11y={false} />
          <Skeleton width={88} height={36} withA11y={false} />
          <Skeleton width="78%" height={22} withA11y={false} />
          <Skeleton width="90%" height={20} withA11y={false} />
          <div className={panelStyles.nextSession_participants}>
            <Skeleton width={48} height={20} withA11y={false} />
            <Skeleton width={65} height={20} withA11y={false} />
          </div>
          <Skeleton height={8} withA11y={false} />
        </Card>
      </div>
    </BrowsePanel>
  </SkeletonStatus>
);
