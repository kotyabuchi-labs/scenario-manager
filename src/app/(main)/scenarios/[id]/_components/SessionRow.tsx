import { CaretRight } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Card } from '@/components/elements/card/card';
import { DateBlock } from '@/components/elements/DateBlock';
import { ParticipantTypes } from '@/db/enum';
import { underlineLabel } from '@/styles/interaction';

import type { SessionWithKeeper } from '../interface';

type SessionRowProps = {
  session: SessionWithKeeper;
  isUpcoming: boolean;
};

/** 日程・GM・フェーズを添えたセッション詳細へのリンクを表示する。 */
export const SessionRow = ({ session, isUpcoming }: SessionRowProps) => {
  const { gameSessionId, sessionName, sessionPhase, keeper, schedule } =
    session;
  const date = schedule?.date;
  const startTime = schedule?.startTime;
  const scheduleMeta = isUpcoming
    ? startTime && `${startTime}〜`
    : `${session.participantCount}人参加`;
  const meta = [
    isNil(keeper)
      ? null
      : `${ParticipantTypes.KEEPER.shortLabel}: ${keeper.nickname}`,
    scheduleMeta,
  ]
    .filter(Boolean)
    .join(' ・ ');

  return (
    <Card
      asChild
      className={`group ${styles.relatedCard} ${styles.sessionRow}`}
      interactive
      padding="sm"
      radius="md"
    >
      <Link href={`/sessions/${gameSessionId}`}>
        <DateBlock
          date={date}
          size="small"
          isHighlighted={isUpcoming}
          accessiblePrefix={isUpcoming ? '開催予定' : '日程'}
        />
        <span className={styles.sessionRow_info}>
          <span className={`${styles.sessionRow_name} ${underlineLabel}`}>
            {sessionName}
          </span>
          {meta ? <span className={styles.sessionRow_meta}>{meta}</span> : null}
        </span>
        <SessionPhaseBadge phase={sessionPhase} />
        <CaretRight aria-hidden="true" className={styles.sessionRow_caret} />
      </Link>
    </Card>
  );
};
