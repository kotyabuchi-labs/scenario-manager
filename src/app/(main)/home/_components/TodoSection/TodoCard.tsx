import { useId } from 'react';
import { Calendar, CaretRight, ListBullets } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { LinkButton } from '@/components/elements/link-button';
import { ParticipantTypes } from '@/db/enum';

import type { HomeTodo } from '../../interface';

type TodoCardProps = {
  todo: HomeTodo;
};

export const TodoCard = ({ todo }: TodoCardProps) => {
  const titleId = useId();
  const isApplication = todo.kind === 'application';
  const Icon = isApplication ? ListBullets : Calendar;
  const sessionHref = `/sessions/${todo.gameSessionId}` as const;

  return (
    <Card asChild padding="sm" className={styles.card}>
      <li>
        <div className={styles.card_header}>
          <span
            className={
              isApplication
                ? styles.card_iconApplication
                : styles.card_iconAvailability
            }
          >
            <Icon size={18} aria-hidden="true" />
          </span>
          <span className={styles.card_kind}>
            {isApplication ? '参加申請' : 'スケジュール提出'}
          </span>
          {isApplication && todo.isHost ? (
            <ParticipantRoleBadge participant="host" />
          ) : null}
          {isApplication && todo.isKeeper ? (
            <ParticipantRoleBadge participant={ParticipantTypes.KEEPER.value} />
          ) : null}
          {isApplication ? (
            <Badge size="sm" variant="muted">
              {todo.pendingCount}件の申請
            </Badge>
          ) : null}
        </div>
        <h3 id={titleId} className={styles.card_sessionName}>
          <Link href={sessionHref} className={styles.card_sessionLink}>
            {todo.sessionName}
          </Link>
        </h3>
        <p className={styles.description}>
          {isApplication
            ? '承認を待っている参加申請があります。'
            : '日程調整に向けて、空き時間を提出してください。'}
        </p>
        <LinkButton
          href={
            isApplication
              ? `${sessionHref}/applications`
              : `${sessionHref}/schedule/availability`
          }
          variant="ghost"
          status="secondary"
          size="xs"
          className={styles.card_action}
          aria-describedby={titleId}
        >
          {isApplication ? '申請を確認' : 'スケジュールを提出'}
          <CaretRight size={16} aria-hidden="true" />
        </LinkButton>
      </li>
    </Card>
  );
};
