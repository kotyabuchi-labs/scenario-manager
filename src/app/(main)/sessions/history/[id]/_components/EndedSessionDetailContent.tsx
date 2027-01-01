'use client';

import { useId, useRef } from 'react';
import { isNil } from 'ramda';

import { SessionDetailBackLink } from '../../../[id]/_components/SessionDetailBackLink';
import { SessionDetailFrame } from '../../../[id]/_components/SessionDetailFrame';
import { StatTiles } from '../../../[id]/_components/SessionStats/StatTiles';
import * as detailStyles from '../../../[id]/styles';
import { getEndedSessionSections } from '../sections';
import { CompanionsSection } from './CompanionsSection';
import { EndedSessionHeader } from './EndedSessionHeader';
import { PlayedScenarioCard } from './PlayedScenarioCard';
import { SessionRecapSection } from './SessionRecapSection';
import { SessionReviewSection } from './SessionReviewSection';
import { SessionReviewUnavailable } from './SessionReviewUnavailable';

import { BrowsePanelToc } from '@/components/blocks/BrowsePanel/BrowsePanelToc';
import { getParticipantRoleLabel } from '@/components/blocks/ParticipantRoleBadge/labels';
import { SectionToc } from '@/components/blocks/SectionToc';
import { LinkButton } from '@/components/elements/link-button';
import { ParticipantTypes, SessionPhases } from '@/db/enum';
import { formatMinutesToHours, formatPlaytime } from '@/lib/formatters';
import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { EndedSessionView } from '../interface';

type EndedSessionDetailContentProps = { view: EndedSessionView };

/** 完了・中止したセッションの開催情報と参加者を表示する。 */
export const EndedSessionDetailContent = ({
  view,
}: EndedSessionDetailContentProps) => {
  const {
    gameSessionId,
    sessionPhase,
    schedule,
    scenario,
    participants,
    currentUserId,
    recap,
    ownReview,
  } = view;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const tocTitleId = useId();
  const sections = getEndedSessionSections({
    hasRecap: !isNil(recap),
    hasReview: !isNil(ownReview),
  });
  const hasToc = sections.length > 0;
  const duration =
    sessionPhase === SessionPhases.COMPLETED.value
      ? schedule?.durationMinutes
      : null;
  const minPlaytime = scenario?.minPlaytime;
  const maxPlaytime = scenario?.maxPlaytime;
  const hasEstimate = !isNil(minPlaytime) || !isNil(maxPlaytime);
  const estimatedTime =
    !isNil(duration) && hasEstimate
      ? `想定 ${formatPlaytime(minPlaytime, maxPlaytime)}`
      : undefined;
  const counts = { KEEPER: 0, PLAYER: 0, SPECTATOR: 0 };
  for (const { participantType } of participants) {
    counts[participantType]++;
  }
  const participantNote = Object.values(ParticipantTypes)
    .filter(({ value }) => counts[value] > 0)
    .map(({ value }) => `${getParticipantRoleLabel(value)} ${counts[value]}`)
    .join('・');

  return (
    <SessionDetailFrame
      asideBelowContent
      backBar={<SessionDetailBackLink hideInTwoPane />}
      mobileToc={
        hasToc ? (
          <BrowsePanelToc sections={sections} titleRef={titleRef} />
        ) : null
      }
      intro={<EndedSessionHeader view={view} titleRef={titleRef} />}
      aside={
        <>
          <PlayedScenarioCard scenario={scenario} />
          <LinkButton href={`/sessions/${gameSessionId}`} variant="outline">
            セッション詳細を開く
          </LinkButton>
          {hasToc ? (
            <div className={detailStyles.detailAsideContents}>
              <div>
                <h2 id={tocTitleId} className={detailStyles.detailTocTitle}>
                  目次
                </h2>
                <SectionToc
                  sections={sections}
                  appearance="rows"
                  ariaLabelledBy={tocTitleId}
                />
              </div>
            </div>
          ) : null}
        </>
      }
    >
      <StatTiles
        items={[
          {
            label: '開催日',
            value: isNil(schedule) ? (
              '—'
            ) : (
              <time dateTime={schedule.date}>
                {formatSessionDateLong(schedule.date)}
              </time>
            ),
          },
          {
            label: 'プレイ時間',
            value: isNil(duration) ? '—' : formatMinutesToHours(duration),
            note: estimatedTime,
          },
          {
            label: '参加者',
            value: `${participants.length}人`,
            note: participantNote || undefined,
          },
        ]}
      />
      {isNil(recap) ? null : (
        <SessionRecapSection sessionId={gameSessionId} recap={recap} />
      )}
      <CompanionsSection
        participants={participants}
        currentUserId={currentUserId}
      />
      {ownReview === 'unavailable' ? <SessionReviewUnavailable /> : null}
      {isNil(ownReview) ||
      ownReview === 'unavailable' ||
      isNil(scenario) ||
      isNil(currentUserId) ? null : (
        <SessionReviewSection
          scenarioId={scenario.scenarioId}
          currentUserId={currentUserId}
          ownReview={ownReview}
        />
      )}
    </SessionDetailFrame>
  );
};
