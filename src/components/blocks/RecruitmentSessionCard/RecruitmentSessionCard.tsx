import { Clock } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import {
  SessionCard,
  SessionCardMeta,
  type SessionCardProps,
} from '@/components/blocks/SessionCard';
import { Avatar } from '@/components/elements/avatar';
import { ParticipantTypes, SessionVisibilities } from '@/db/enum';
import { formatPlaytime } from '@/lib/formatters';
import { formatSeatLabel, getRecruitmentDate } from '@/lib/recruitmentCard';

import type { RecruitmentCardSession } from '@/lib/recruitmentCard';

type RecruitmentSessionCardProps = Pick<
  SessionCardProps,
  'heading' | 'href' | 'layout'
> & {
  session: RecruitmentCardSession;
};

/** 募集一覧と作成時のプレビューで開催条件と空き状況を表示する。 */
export const RecruitmentSessionCard = ({
  session,
  heading,
  href,
  layout,
}: RecruitmentSessionCardProps) => {
  const duration =
    isNil(session.minPlaytime) && isNil(session.maxPlaytime)
      ? null
      : formatPlaytime(session.minPlaytime, session.maxPlaytime);
  const seats = formatSeatLabel(session.remainingSeatCount, session.maxPlayer);
  const organizerName = session.organizerName?.trim();

  return (
    <SessionCard
      title={session.sessionName || session.scenarioName}
      heading={heading}
      href={href}
      prefetch={false}
      layout={layout}
      date={getRecruitmentDate(
        session.scheduleTimeBlocks,
        session.scheduleDate,
      )}
      systemName={session.systemName}
      systemColor={session.systemColor}
      phase={session.sessionPhase}
      isBeginnerFriendly={session.isBeginnerFriendly}
      isKeeperUndecided={session.isKeeperUndecided}
      isFollowersOnly={
        session.visibility === SessionVisibilities.FOLLOWERS_ONLY.value
      }
      description={session.sessionDescription}
      meta={
        <>
          {organizerName ? (
            <SessionCardMeta
              screenReaderLabel={
                session.isKeeperUndecided
                  ? '作成者'
                  : ParticipantTypes.KEEPER.shortLabel
              }
              icon={
                <Avatar
                  size="xs"
                  initial={Array.from(organizerName)[0] ?? ''}
                />
              }
            >
              {organizerName}
            </SessionCardMeta>
          ) : null}
          {duration ? (
            <SessionCardMeta icon={<Clock />}>{duration}</SessionCardMeta>
          ) : null}
          <SessionCardMeta align="end">
            <span className={styles.seats}>
              <strong className={styles.seatStatus}>{seats.status}</strong>
              {seats.capacity ? <span>{seats.capacity}</span> : null}
            </span>
          </SessionCardMeta>
        </>
      }
    />
  );
};
