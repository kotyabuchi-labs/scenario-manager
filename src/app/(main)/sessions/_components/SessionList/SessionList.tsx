'use client';

import { Clock, Users } from '@phosphor-icons/react/ssr';
import { usePathname } from 'next/navigation';
import { isNil } from 'ramda';

import {
  getSessionCardRoles,
  getSessionCardTitle,
} from '../../sessionCardLabels';
import * as styles from './styles';

import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { SessionCard, SessionCardMeta } from '@/components/blocks/SessionCard';
import { SessionSchedule } from '@/components/blocks/SessionSchedule';
import { formatPlaytime } from '@/lib/formatters';
import { formatSessionTime, toSessionSchedule } from '@/lib/sessionSchedule';

import type { Route } from 'next';
import type {
  MySessionWithRole,
  NextUpcomingSession,
  UpcomingSession,
} from '../../interface';

type ListSession = MySessionWithRole &
  Partial<Pick<UpcomingSession, 'actionLabel'>>;

type SessionListProps = {
  sessions: ListSession[];
  getHref?: (session: MySessionWithRole) => Route<string>;
  nextSession?: NextUpcomingSession | null | undefined;
};

const getCardSchedule = (
  session: MySessionWithRole,
  nextStartsAt: NextUpcomingSession['startsAt'] | null,
) => {
  const [nextSchedule] = toSessionSchedule([], nextStartsAt);
  const schedules = toSessionSchedule(
    session.scheduleTimeBlocks,
    session.scheduleDate,
  );
  const primarySchedule = isNil(nextSchedule)
    ? schedules[0]
    : (schedules.find(
        ({ date, startTime }) =>
          date === nextSchedule.date && startTime === nextSchedule.startTime,
      ) ?? nextSchedule);
  const otherSchedules = schedules.filter(
    (row) =>
      row !== primarySchedule &&
      (row.date !== primarySchedule?.date || !isNil(row.startTime)),
  );
  const { minPlaytime, maxPlaytime } = session.scenario ?? {};
  const duration =
    isNil(minPlaytime) && isNil(maxPlaytime)
      ? null
      : `約${formatPlaytime(minPlaytime ?? maxPlaytime, maxPlaytime ?? minPlaytime)}`;

  return {
    date: primarySchedule?.date,
    time: isNil(primarySchedule)
      ? duration
      : formatSessionTime(primarySchedule),
    isNext: !isNil(nextSchedule),
    otherSchedules,
  };
};

export const SessionList = ({
  sessions,
  getHref,
  nextSession,
}: SessionListProps) => {
  const pathname = usePathname();
  if (sessions.length === 0) {
    return null;
  }

  return (
    <div className={styles.list_container}>
      <div className={styles.list_grid}>
        {sessions.map((session) => {
          const href =
            getHref?.(session) ??
            (`/sessions/${session.gameSessionId}` as Route);
          const { date, time, isNext, otherSchedules } = getCardSchedule(
            session,
            nextSession?.gameSessionId === session.gameSessionId
              ? nextSession.startsAt
              : null,
          );
          const participantCount =
            session.maxParticipantCount === 0
              ? `${session.confirmedCount}人`
              : `${session.confirmedCount} / ${session.maxParticipantCount}人`;

          return (
            <SessionCard
              key={session.gameSessionId}
              title={getSessionCardTitle(session)}
              heading="h3"
              href={href}
              isSelected={pathname === href.split(/[?#]/, 1)[0]}
              date={date}
              isNext={isNext}
              systemName={session.scenario?.system?.name}
              systemColor={session.scenario?.system?.color}
              phase={session.sessionPhase}
              action={session.actionLabel}
              meta={
                <>
                  {getSessionCardRoles(session).map((role) => (
                    <ParticipantRoleBadge key={role} participant={role} />
                  ))}
                  <SessionCardMeta icon={<Users />} screenReaderLabel="参加者">
                    {participantCount}
                  </SessionCardMeta>
                  {time ? (
                    <SessionCardMeta icon={<Clock />}>{time}</SessionCardMeta>
                  ) : null}
                </>
              }
              details={
                otherSchedules.length > 0 ? (
                  <SessionSchedule rows={otherSchedules} />
                ) : null
              }
            />
          );
        })}
      </div>
    </div>
  );
};
