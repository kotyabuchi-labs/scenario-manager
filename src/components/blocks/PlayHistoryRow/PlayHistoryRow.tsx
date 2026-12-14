import Link from 'next/link';
import { isNil } from 'ramda';

import { PlayHistoryRowContent } from './PlayHistoryRowContent';
import * as styles from './styles';

import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { SessionPhases } from '@/db/enum';
import { formatMinutesToHours } from '@/lib/formatters';

import type { Route } from 'next';
import type { ComponentProps } from 'react';

type PlayHistoryRowProps = {
  href: Route;
  date?: string | undefined;
  systemName?: string | null;
  title: string;
  participants: {
    userId: string;
    nickname: string | null;
    image: string | null;
  }[];
  durationMinutes: number | null;
  roleLabel: string;
  sessionPhase: ComponentProps<typeof SessionPhaseBadge>['phase'];
};

/** 日付と参加時の情報を、セッション詳細へのリンクとして表示する。 */
export const PlayHistoryRow = ({
  href,
  date,
  systemName,
  title,
  participants,
  durationMinutes,
  roleLabel,
  sessionPhase,
}: PlayHistoryRowProps) => {
  const duration =
    sessionPhase === SessionPhases.CANCELLED.value || isNil(durationMinutes)
      ? '—'
      : formatMinutesToHours(durationMinutes);

  return (
    <li>
      <Link href={href} prefetch={false} className={styles.historyRow_link}>
        <PlayHistoryRowContent
          date={date}
          title={
            <>
              {systemName ? (
                <span className={styles.historyRow_system}>{systemName}</span>
              ) : null}
              <strong>{title}</strong>
            </>
          }
          metadata={
            <>
              <span
                role="img"
                aria-label={`参加者 ${participants.length}人`}
                className={styles.historyRow_participants}
              >
                {participants.map(({ userId, nickname, image }) => (
                  <Avatar
                    key={userId}
                    src={image ?? ''}
                    initial={Array.from(nickname?.trim() ?? '')[0] ?? ''}
                    size="sm"
                    tone="neutral"
                    className={styles.historyRow_avatar}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className={styles.historyRow_duration}>{duration}</span>
              <Badge variant="subtle" size="xs">
                {roleLabel}
              </Badge>
              <SessionPhaseBadge phase={sessionPhase} />
            </>
          }
        />
      </Link>
    </li>
  );
};

export type { PlayHistoryRowProps };
