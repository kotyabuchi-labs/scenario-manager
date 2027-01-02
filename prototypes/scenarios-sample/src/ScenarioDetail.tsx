import { useCallback, useId, useOptimistic, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, isNotFound } from '@tanstack/react-router';
import { isNil } from 'ramda';

import {
  LoadingActions,
  LoadingReviews,
  LoadingRows,
  LoadingStats,
} from './LoadingSections';
import { NotFound } from './NotFound';
import {
  findScenarioSummary,
  type ScenarioSummary,
  scenarioDetailQueryOptions,
} from './scenarioDetailQuery';

import { ReviewSection } from '@/app/(main)/scenarios/[id]/_components/ReviewSection';
import { ScenarioBasicInfo } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioBasicInfo';
import { ScenarioDetailActions } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioDetailActions';
import { ScenarioDetailAside } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioDetailAside';
import { ScenarioDetailHero } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioDetailHero';
import { ScenarioStats } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioStats';
import * as styles from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/styles';
import { ScenarioDetailSkeleton } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailSkeleton';
import { SessionSection } from '@/app/(main)/scenarios/[id]/_components/SessionSection';
import { VideoSection } from '@/app/(main)/scenarios/[id]/_components/VideoSection';
import {
  setFavoriteForCurrentUserAction,
  setPlayedForCurrentUserAction,
} from '@/app/(main)/scenarios/[id]/actions';
import { canEditScenario } from '@/app/(main)/scenarios/[id]/canEditScenario';
import { getDistributionSource } from '@/app/(main)/scenarios/[id]/distribution';
import {
  getScenarioDetailSections,
  SCENARIO_DETAIL_SECTION_IDS,
} from '@/app/(main)/scenarios/[id]/sections';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { BrowsePanelToc } from '@/components/blocks/BrowsePanel/BrowsePanelToc';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Tag } from '@/components/elements/Tag';
import { useAuth } from '@/context';
import { parseTimestamp } from '@/lib/dateTime';
import { getQueryClient } from '@/lib/queryClient';

import type { ScenarioDetailViewModel } from '@/app/(main)/scenarios/[id]/viewModel';

const route = getRouteApi('/scenarios/$id');

/** 前に見た詳細か、無ければ一覧の情報を先に出し、届いた分から埋める */
export default function ScenarioDetail() {
  const { id } = route.useParams() as { id: string };
  const { user } = useAuth();
  const viewerId = user?.userId ?? null;
  const { data: viewModel, error } = useQuery({
    ...scenarioDetailQueryOptions(viewerId, id),
    // 開くたびの取り直しはルーターの loader が始めている
    refetchOnMount: false,
  });
  const scenario =
    viewModel?.scenario ?? findScenarioSummary(getQueryClient(), viewerId, id);
  // 一覧を出したあとに、ほかの人が消したとき
  if (isNotFound(error)) return <NotFound />;
  if (isNil(viewModel) && !isNil(error)) throw error;
  if (isNil(scenario)) return <ScenarioDetailSkeleton />;
  return (
    <ScenarioDetailPanel key={id} scenario={scenario} viewModel={viewModel} />
  );
}

/** 今の ScenarioDetailPanel に、まだ届いていない部分だけの骨組みを足したもの */
const ScenarioDetailPanel = ({
  scenario,
  viewModel,
}: {
  scenario: ScenarioSummary;
  viewModel: ScenarioDetailViewModel | undefined;
}) => {
  const { scenarioId, description, tags } = scenario;
  // レビューの投稿と一緒にプレイ済みにするときも、ボタンの表示を先に変える
  const [isPlayed, setIsPlayed] = useOptimistic(viewModel?.isPlayed ?? null);
  const { user } = useAuth();
  const isLoggedIn = !isNil(user);
  const canEdit = canEditScenario(user, scenario.createdById);
  const distributeUrl =
    getDistributionSource(scenario.distributeUrl)?.url ?? null;
  const sections = getScenarioDetailSections(scenario);
  const currentUserId = viewModel?.currentUserId;
  const headingPrefix = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { openedInApp } = useTwoPaneState();
  const ids = SCENARIO_DETAIL_SECTION_IDS;
  const overviewHeadingId = `${headingPrefix}-overview`;
  const infoHeadingId = `${headingPrefix}-info`;
  const tagsHeadingId = `${headingPrefix}-tags`;
  const reviewsHeadingId = `${headingPrefix}-reviews`;
  const sessionsHeadingId = `${headingPrefix}-sessions`;
  const videosHeadingId = `${headingPrefix}-videos`;
  const hasOverview = sections.some(({ id }) => id === ids.overview);
  const hasTags = sections.some(({ id }) => id === ids.tags);

  const setTitleRef = useCallback(
    (title: HTMLHeadingElement | null) => {
      titleRef.current = title;
      if (!openedInApp || isNil(title)) return;

      const frame = requestAnimationFrame(() => {
        title.focus({ preventScroll: true });
      });
      return () => {
        cancelAnimationFrame(frame);
        titleRef.current = null;
      };
    },
    [openedInApp],
  );

  return (
    <BrowsePanel layout="detail" detailLayout="withToc">
      <BrowsePanelToc sections={sections} titleRef={titleRef} />

      <article className={styles.article}>
        <ScenarioDetailHero
          scenario={scenario}
          titleRef={setTitleRef}
          actions={
            isNil(viewModel) && isLoggedIn ? (
              <LoadingActions
                scenarioId={scenarioId}
                hasDistribution={!isNil(distributeUrl)}
                canEdit={canEdit}
              />
            ) : (
              <ScenarioDetailActions
                scenarioId={scenarioId}
                isLoggedIn={isLoggedIn}
                canEdit={canEdit}
                isFavorite={isNil(viewModel) ? false : viewModel.isFavorite}
                isPlayed={isNil(viewModel) ? false : isPlayed}
                distributeUrl={distributeUrl}
                onSetFavorite={setFavoriteForCurrentUserAction.bind(
                  null,
                  scenarioId,
                )}
                onSetPlayed={setPlayedForCurrentUserAction.bind(
                  null,
                  scenarioId,
                )}
              />
            )
          }
        />
        {isNil(viewModel) ? (
          <LoadingStats scenario={scenario} />
        ) : (
          <ScenarioStats
            scenario={viewModel.scenario}
            playedCount={viewModel.playedCount}
          />
        )}

        {hasOverview ? (
          <>
            <section
              id={ids.overview}
              aria-labelledby={overviewHeadingId}
              className={styles.sectionContent}
            >
              <h2 id={overviewHeadingId} className={styles.sectionTitle}>
                概要
              </h2>
              <p className={styles.overview_text}>{description}</p>
            </section>
            <hr className={styles.divider} />
          </>
        ) : null}

        <section
          id={ids.info}
          aria-labelledby={infoHeadingId}
          className={styles.sectionContent}
        >
          <h2 id={infoHeadingId} className={styles.sectionTitle}>
            基本情報
          </h2>
          <ScenarioBasicInfo scenario={scenario} />
        </section>

        {hasTags ? (
          <section
            id={ids.tags}
            aria-labelledby={tagsHeadingId}
            className={styles.sectionContent}
          >
            <h2 id={tagsHeadingId} className={styles.sectionTitle}>
              タグ
            </h2>
            <ul className={styles.tagList}>
              {tags.map(({ tagId, name, color }) => (
                <li key={tagId}>
                  <Tag label={name} color={color} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <hr className={styles.divider} />

        <section id={ids.reviews} aria-labelledby={reviewsHeadingId}>
          {isNil(viewModel) ? (
            <LoadingReviews headingId={reviewsHeadingId} />
          ) : (
            <ReviewSection
              key={scenarioId}
              headingId={reviewsHeadingId}
              firstPage={viewModel.reviewPage}
              {...(currentUserId ? { currentUserId } : {})}
              scenarioId={scenarioId}
              scenarioName={scenario.name}
              isPlayed={isPlayed}
              hasOwnReview={viewModel.hasOwnReview}
              onMarkPlayed={() => setIsPlayed(true)}
            />
          )}
        </section>

        <section id={ids.sessions} aria-labelledby={sessionsHeadingId}>
          {isNil(viewModel) ? (
            <LoadingRows headingId={sessionsHeadingId} title="関連セッション" />
          ) : (
            <SessionSection
              headingId={sessionsHeadingId}
              scenarioId={scenarioId}
              sessions={viewModel.sessions}
              isLoggedIn={isLoggedIn}
              now={parseTimestamp(viewModel.now)}
            />
          )}
        </section>

        <section id={ids.videos} aria-labelledby={videosHeadingId}>
          {isNil(viewModel) ? (
            <LoadingRows headingId={videosHeadingId} title="プレイ動画" />
          ) : (
            <VideoSection
              key={scenarioId}
              headingId={videosHeadingId}
              videos={viewModel.videos}
              {...(currentUserId ? { currentUserId } : {})}
              scenarioId={scenarioId}
              scenarioName={scenario.name}
              registrableSessions={viewModel.registrableSessions}
            />
          )}
        </section>
      </article>

      <ScenarioDetailAside
        sections={sections}
        nextSession={viewModel?.nextSession ?? null}
      />
    </BrowsePanel>
  );
};
