import { Fragment, useId } from 'react';
import Link from 'next/link';
import { isNil } from 'ramda';

import {
  getSessionCardRoles,
  getSessionCardTitle,
} from '../../sessionCardLabels';

import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { getParticipantRoleLabel } from '@/components/blocks/ParticipantRoleBadge/labels';
import { DateBlock } from '@/components/elements/DateBlock';
import { SessionPhases } from '@/db/enum';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { Route } from 'next';
import type { Ref } from 'react';
import type { SessionCompactRowSession } from '../../interface';

type SessionCompactRowProps = {
  session: SessionCompactRowSession;
  listQuery: string;
  date?: string;
  isSelected?: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

const compactActionLabels = {
  詳細を見る: null,
  申請を確認: '申請を確認',
  スケジュールを提出: 'スケジュール未提出',
  承認待ち: '申請中',
} satisfies Record<
  NonNullable<SessionCompactRowSession['actionLabel']>,
  string | null
>;

export const SessionCompactRow = ({
  session,
  listQuery,
  date,
  isSelected = false,
  ref,
}: SessionCompactRowProps) => {
  const titleId = useId();
  const systemId = useId();
  const dateId = useId();
  const detailsId = useId();
  const [schedule] = toSessionSchedule(
    session.scheduleTimeBlocks,
    session.scheduleDate,
  );
  const phaseLabel = SessionPhases[session.sessionPhase].label;
  const { actionLabel } = session;
  let status: string = phaseLabel;
  if (!isNil(actionLabel)) {
    status = isNil(schedule)
      ? (compactActionLabels[actionLabel] ?? phaseLabel)
      : schedule.startTime
        ? `${schedule.startTime}〜`
        : '';
  }
  const roles = getSessionCardRoles(session);
  const systemName = session.scenario?.system?.name || 'システム未設定';
  const hasDetails = Boolean(status) || roles.length > 0;
  const descriptionIds = `${systemId} ${dateId}`;

  return (
    <Link
      ref={ref}
      href={`/sessions/${session.gameSessionId}${listQuery}` as Route}
      prefetch={false}
      aria-labelledby={titleId}
      aria-describedby={
        hasDetails ? `${descriptionIds} ${detailsId}` : descriptionIds
      }
      aria-current={isSelected ? 'page' : undefined}
      className={browseCompactRow}
    >
      <BrowseCompactRowContent
        leading={
          <DateBlock
            id={dateId}
            date={date ?? schedule?.date}
            size="small"
            isHighlighted={isSelected}
          />
        }
        eyebrow={<span id={systemId}>{systemName}</span>}
        title={<span id={titleId}>{getSessionCardTitle(session)}</span>}
        summary={
          hasDetails ? (
            <span id={detailsId}>
              {status}
              {roles.map((role, index) => (
                <Fragment key={role}>
                  {status || index > 0 ? ' ・ ' : null}
                  <span>{getParticipantRoleLabel(role)}</span>
                </Fragment>
              ))}
            </span>
          ) : null
        }
      />
    </Link>
  );
};
