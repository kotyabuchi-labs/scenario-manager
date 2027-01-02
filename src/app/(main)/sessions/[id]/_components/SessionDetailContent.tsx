'use client';

import { useId, useOptimistic, useRef, useState } from 'react';
import { isNil } from 'ramda';

import {
  countConfirmedParticipants,
  getFullSeatLabel,
} from '../../participantCount';
import * as styles from '../styles';
import { BasicInfoSection } from './BasicInfoSection';
import {
  ChannelTemplateSection,
  isDeletionFinished,
} from './ChannelTemplateSection';
import { GMNotesSection } from './GMNotesSection';
import { ParticipantsSection } from './ParticipantsSection';
import { SessionActionCard } from './SessionActionCard';
import { SessionActions } from './SessionActions';
import { SessionCountdownCard } from './SessionCountdownCard';
import { SessionDetailBackLink } from './SessionDetailBackLink';
import { SessionDetailFrame } from './SessionDetailFrame';
import { SessionPhaseStepper } from './SessionPhaseStepper';
import { SessionStats } from './SessionStats';
import { TimelineSection } from './TimelineSection';
import { ToolsSection } from './ToolsSection';

import { browseDetailTitle } from '@/components/blocks/BrowsePanel';
import { BrowsePanelToc } from '@/components/blocks/BrowsePanel/BrowsePanelToc';
import { SectionToc } from '@/components/blocks/SectionToc';
import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Badge } from '@/components/elements/badge';
import { canViewSessionLinks } from '@/lib/sessionLinks';
import {
  compareSessionSchedules,
  toSessionSchedule,
} from '@/lib/sessionSchedule';

import type { Database } from '@/db/types';
import type {
  ScenarioSystem,
  SessionChannelTemplateView,
  SessionDetailView,
  TimelineEvent,
  UserRole,
} from '../../interface';
import type { SessionBasicInfoValues } from '../schema';

type SessionDetailContentProps = {
  session: SessionDetailView;
  timeline: TimelineEvent[];
  userRole: UserRole;
  currentUserId: string | null;
  /** サーバーが決めた日本時間の今日（YYYY-MM-DD）。 */
  today: string;
  /** 現在のユーザーの参加ステータス */
  participantStatus?:
    | Database['public']['Enums']['participant_status']
    | undefined;
  hasAvailabilitySubmission?: boolean;
  /** プレイヤーの PC 番号を選べる人（進行役）か */
  canAssignPlayerSlots?: boolean;
  /** Discord のチャンネルの構成。節を出さないときは渡さない */
  channelTemplate?: SessionChannelTemplateView | undefined;
  /** システム一覧（シナリオ検索モーダル用） */
  systems?: ScenarioSystem[];
};

export const SessionDetailContent = ({
  session,
  timeline,
  userRole,
  currentUserId,
  today,
  participantStatus,
  hasAvailabilitySubmission = false,
  canAssignPlayerSlots = false,
  channelTemplate,
  systems = [],
}: SessionDetailContentProps) => {
  const [shownSession, showBasicInfo] = useOptimistic(
    session,
    (
      current,
      {
        sessionName,
        maxParticipantCount,
        isBeginnerFriendly,
      }: SessionBasicInfoValues,
    ) => ({ ...current, sessionName, maxParticipantCount, isBeginnerFriendly }),
  );
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [capacityEditKey, setCapacityEditKey] = useState(0);
  const editCapacity = () => setCapacityEditKey((key) => key + 1);
  const tocTitleId = useId();
  const isManager = userRole === 'manager';
  // 終わったセッションでは、消えると構成が届かなくなって節ごと消えるので、節の外で覚えておく
  const [isDeletionRequested, setIsDeletionRequested] = useState(false);
  if (
    channelTemplate?.status === 'created' &&
    channelTemplate.isDeleting &&
    !isDeletionRequested
  ) {
    setIsDeletionRequested(true);
  }
  // 消したあとにほかの画面で作り始めたら、作成が止まっても「削除しました」に戻さない
  if (channelTemplate?.status === 'creating' && isDeletionRequested) {
    setIsDeletionRequested(false);
  }
  const isDeleted =
    isManager && isDeletionRequested && isDeletionFinished(channelTemplate);
  const hasChannels = !isNil(channelTemplate) || isDeleted;
  const prefix = `session-${session.gameSessionId}`;
  const sections = [
    { id: `${prefix}-basic`, label: '基本情報' },
    ...(session.sessionDescription
      ? [{ id: `${prefix}-description`, label: '募集内容' }]
      : []),
    { id: `${prefix}-participants`, label: '参加者' },
    { id: `${prefix}-tools`, label: '会場・ツール' },
    ...(hasChannels
      ? [{ id: `${prefix}-channels`, label: 'Discordのチャンネル' }]
      : []),
    ...(isManager ? [{ id: `${prefix}-memo`, label: 'GMメモ' }] : []),
    { id: `${prefix}-timeline`, label: 'タイムライン' },
  ];
  const confirmedCount = countConfirmedParticipants(session.participants);
  const schedules = toSessionSchedule(
    session.scheduleTimeBlocks,
    session.scheduleDate,
  ).sort(compareSessionSchedules);
  const schedule =
    schedules.find(({ date }) => date >= today) ?? schedules[0] ?? null;
  const actionProps = {
    session,
    userRole,
    currentUserId,
    participantStatus,
    hasAvailabilitySubmission,
  };
  return (
    <SessionDetailFrame
      backBar={<SessionDetailBackLink hideInTwoPane={!isNil(currentUserId)} />}
      mobileToc={<BrowsePanelToc sections={sections} titleRef={titleRef} />}
      aside={
        <>
          <SessionActionCard {...actionProps} onEditCapacity={editCapacity} />
          <div className={styles.detailAsideContents}>
            <div>
              <h2 id={tocTitleId} className={styles.detailTocTitle}>
                目次
              </h2>
              <SectionToc
                sections={sections}
                appearance="rows"
                ariaLabelledBy={tocTitleId}
              />
            </div>
            <SessionCountdownCard
              session={shownSession}
              schedule={schedule}
              today={today}
              confirmedCount={confirmedCount}
              userRole={userRole}
            />
          </div>
        </>
      }
      intro={
        <>
          <header className={styles.detailIntro}>
            {session.scenario?.system && (
              <p className={styles.detailSystem}>
                {session.scenario.system.name}
              </p>
            )}
            <h1 ref={titleRef} tabIndex={-1} className={browseDetailTitle}>
              {shownSession.sessionName}
            </h1>
            <div className={styles.detailChips}>
              <SessionPhaseBadge phase={session.sessionPhase} />
              {shownSession.isBeginnerFriendly && (
                <Badge className={styles.detailChip}>初心者歓迎</Badge>
              )}
              {isManager && (
                <Badge className={styles.detailChip}>あなたが主催</Badge>
              )}
            </div>
          </header>
          {isManager ? (
            <SessionPhaseStepper
              phase={session.sessionPhase}
              actions={
                <SessionActions
                  {...actionProps}
                  onEditCapacity={editCapacity}
                />
              }
            />
          ) : null}
          <SessionStats
            session={shownSession}
            schedule={schedule}
            schedules={schedules}
            confirmedCount={confirmedCount}
          />
        </>
      }
    >
      <BasicInfoSection
        capacityEditKey={capacityEditKey}
        session={session}
        showEditButton={isManager}
        systems={systems}
        sectionPrefix={prefix}
        onOptimisticUpdate={showBasicInfo}
      />
      <hr className={styles.subtleHr} />
      <div id={`${prefix}-participants`}>
        <ParticipantsSection
          participants={session.participants}
          userRole={userRole}
          currentUserId={currentUserId}
          maxPlayer={shownSession.maxParticipantCount}
          creatorUserId={session.creator.userId}
          keeperUserId={session.keeper?.userId ?? null}
          sessionId={session.gameSessionId}
          sessionPhase={session.sessionPhase}
          fullSeatLabel={getFullSeatLabel(session)}
          onEditCapacity={editCapacity}
          remainingSeatCount={session.remainingSeatCount}
          canAssignPlayerSlots={canAssignPlayerSlots}
        />
      </div>
      <div id={`${prefix}-tools`}>
        <ToolsSection
          links={session.links}
          canViewLinks={canViewSessionLinks(
            userRole,
            session.participants,
            currentUserId,
          )}
          userRole={userRole}
          sessionId={session.gameSessionId}
        />
      </div>
      {hasChannels && (
        <div id={`${prefix}-channels`}>
          <ChannelTemplateSection
            sessionId={session.gameSessionId}
            sessionName={shownSession.sessionName}
            template={channelTemplate}
            isDeleted={isDeleted}
            onDeletionRequested={() => setIsDeletionRequested(true)}
            onCreationStarted={() => setIsDeletionRequested(false)}
          />
        </div>
      )}
      {isManager && (
        <div id={`${prefix}-memo`}>
          <GMNotesSection
            memo={session.sessionMemo ?? null}
            sessionId={session.gameSessionId}
            showEditButton
          />
        </div>
      )}
      <hr className={styles.subtleHr} />
      <div id={`${prefix}-timeline`}>
        <TimelineSection events={timeline} />
      </div>
    </SessionDetailFrame>
  );
};

export type { SessionDetailContentProps };
