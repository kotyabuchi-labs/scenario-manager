'use client';

import { useCallback, useId, useOptimistic, useRef } from 'react';
import { isNil } from 'ramda';

import { getDistributionSource } from '../../distribution';
import { SCENARIO_DETAIL_SECTION_IDS } from '../../sections';
import { ReviewSection } from '../ReviewSection';
import { SessionSection } from '../SessionSection';
import { VideoSection } from '../VideoSection';
import { ScenarioBasicInfo } from './ScenarioBasicInfo';
import {
  ScenarioDetailActions,
  type ScenarioDetailActionsProps,
} from './ScenarioDetailActions';
import { ScenarioDetailAside } from './ScenarioDetailAside';
import { ScenarioDetailHero } from './ScenarioDetailHero';
import { ScenarioStats } from './ScenarioStats';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { BrowsePanelToc } from '@/components/blocks/BrowsePanel/BrowsePanelToc';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Tag } from '@/components/elements/Tag';
import { parseTimestamp } from '@/lib/dateTime';

import type { getScenarioDetailSections } from '../../sections';
import type { ScenarioDetailViewModel } from '../../viewModel';

type ScenarioDetailPanelProps = ScenarioDetailViewModel &
  Pick<ScenarioDetailActionsProps, 'onSetFavorite' | 'onTogglePlayed'> & {
    sections: ReturnType<typeof getScenarioDetailSections>;
  };

/** シナリオ詳細の本文と、パネルの幅に応じた目次を表示する。 */
export const ScenarioDetailPanel = ({
  scenario,
  sections,
  sessions,
  nextSession,
  videos,
  reviewPage,
  playedCount,
  currentUserId,
  isFavorite,
  isPlayed: savedIsPlayed,
  hasOwnReview,
  registrableSessions,
  isLoggedIn,
  canEdit,
  onSetFavorite,
  onTogglePlayed,
  now,
}: ScenarioDetailPanelProps) => {
  const { scenarioId, description, tags } = scenario;
  // レビューの投稿と一緒にプレイ済みにするときも、ボタンの表示を先に変える
  const [isPlayed, setIsPlayed] = useOptimistic(savedIsPlayed);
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
            <ScenarioDetailActions
              scenarioId={scenarioId}
              isLoggedIn={isLoggedIn}
              canEdit={canEdit}
              isFavorite={isFavorite}
              isPlayed={isPlayed}
              distributeUrl={
                getDistributionSource(scenario.distributeUrl)?.url ?? null
              }
              onSetFavorite={onSetFavorite}
              onTogglePlayed={onTogglePlayed}
            />
          }
        />
        <ScenarioStats scenario={scenario} playedCount={playedCount} />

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
          <ReviewSection
            key={scenarioId}
            headingId={reviewsHeadingId}
            firstPage={reviewPage}
            {...(currentUserId ? { currentUserId } : {})}
            scenarioId={scenarioId}
            scenarioName={scenario.name}
            isPlayed={isPlayed}
            hasOwnReview={hasOwnReview}
            onMarkPlayed={() => setIsPlayed(true)}
          />
        </section>

        <section id={ids.sessions} aria-labelledby={sessionsHeadingId}>
          <SessionSection
            headingId={sessionsHeadingId}
            scenarioId={scenarioId}
            sessions={sessions}
            isLoggedIn={isLoggedIn}
            now={parseTimestamp(now)}
          />
        </section>

        <section id={ids.videos} aria-labelledby={videosHeadingId}>
          <VideoSection
            key={scenarioId}
            headingId={videosHeadingId}
            videos={videos}
            {...(currentUserId ? { currentUserId } : {})}
            scenarioId={scenarioId}
            scenarioName={scenario.name}
            registrableSessions={registrableSessions}
          />
        </section>
      </article>

      <ScenarioDetailAside sections={sections} nextSession={nextSession} />
    </BrowsePanel>
  );
};

export type { ScenarioDetailPanelProps };
