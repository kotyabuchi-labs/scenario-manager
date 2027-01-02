'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { Check } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { participantName } from '../../../participantName';
import { approveApplicationAction, rejectApplicationAction } from '../actions';
import { formatAppliedAt } from '../formatAppliedAt';
import * as styles from '../styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { confirmSave } from '@/lib/confirmSave';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';
import { underlineLabel, underlineLabelOnDark } from '@/styles/interaction';

import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from '../interface';

type ApplicationCardProps = {
  application: ApplicationWithUser;
  sessionId: string;
  /** 楽観的更新後のステータス（undefined の場合は実際のステータスを使用） */
  optimisticStatus?: 'CONFIRMED' | 'REJECTED' | undefined;
  /** プレイヤーの席が埋まっているか（プレイヤーの申請を承認できない） */
  isPlayerSeatFull?: boolean;
  /** 承認・拒否を受け付けるセッションか（完了・中止では受け付けない） */
  canReview: boolean;
  /** 今の GM。GM の枠の申請を承認する前に、入れ替わることを確かめる */
  keeper: ApplicationSessionSummary['keeper'];
  onStatusChange?: (userId: string, status: 'CONFIRMED' | 'REJECTED') => void;
  onSucceeded?: (message: string) => void;
};

/** 申請者・申請文と、承認待ちなら承認・拒否の操作を表示する。 */
export const ApplicationCard = ({
  application,
  sessionId,
  optimisticStatus,
  isPlayerSeatFull = false,
  canReview,
  keeper,
  onStatusChange,
  onSucceeded,
}: ApplicationCardProps) => {
  const noteId = useId();
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [isReplaceDialogOpen, setIsReplaceDialogOpen] = useState(false);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const cardRef = useRef<HTMLElement>(null);

  // 応答を待つ間は押したボタンが消える。失敗してカードが元に戻ったら、エラーの出たカードへ戻す。
  useEffect(() => {
    if (!isPending && !isNil(error)) cardRef.current?.focus();
  }, [isPending, error]);

  const { user, userId, participantType, appliedAt, applicationMessage } =
    application;
  const currentStatus = optimisticStatus ?? application.participantStatus;
  const displayName = participantName(application);
  const personLabel = isNil(user) ? displayName : `${displayName}さん`;
  const isApproveBlocked = participantType === 'PLAYER' && isPlayerSeatFull;

  const replacedKeeper =
    participantType === 'KEEPER' && keeper?.userId !== userId ? keeper : null;

  const run = (
    status: 'CONFIRMED' | 'REJECTED',
    action: (isResend: boolean) => ReturnType<typeof approveApplicationAction>,
    messages: { success: string; done: string },
  ) => {
    setError(null);
    startTransition(async () => {
      onStatusChange?.(userId, status);
      const result = await confirmSave(unconfirmedKey, status, action);
      if (isNil(result)) {
        markSessionListsDirty();
        setError(unconfirmedMessage(messages.done));
        return;
      }
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      markSessionListsDirty();
      onSucceeded?.(messages.success);
    });
  };

  const handleApprove = () => {
    if (isPending) return;
    setIsReplaceDialogOpen(false);
    run(
      'CONFIRMED',
      (isResend) =>
        approveApplicationAction(sessionId, userId, participantType, isResend),
      {
        success: `${displayName}さんの申請を承認しました`,
        done: '参加申請を承認できた',
      },
    );
  };

  const handleApproveClick = () => {
    if (isApproveBlocked || isPending) return;
    if (isNil(replacedKeeper)) handleApprove();
    else setIsReplaceDialogOpen(true);
  };

  const handleReject = () => {
    if (isPending) return;
    setIsRejectDialogOpen(false);
    run(
      'REJECTED',
      (isResend) => rejectApplicationAction(sessionId, userId, isResend),
      {
        success: `${displayName}さんの申請を拒否しました`,
        done: '参加申請を拒否できた',
      },
    );
  };

  return (
    <Card asChild className={styles.card_root} padding="none">
      <article
        ref={cardRef}
        tabIndex={-1}
        aria-label={`${personLabel}の申請`}
        aria-describedby={isNil(error) ? undefined : errorId}
      >
        <div className={styles.card_header}>
          <Avatar
            {...(user?.image ? { src: user.image } : {})}
            aria-hidden="true"
            size="lg"
            tone="neutral"
            initial={Array.from(displayName)[0] ?? ''}
          />
          <div className={styles.card_userInfo}>
            {isNil(user) ? (
              <span className={styles.card_userName}>{displayName}</span>
            ) : (
              <Link
                href={`/users/@${user.userName}`}
                className={`group ${styles.card_userName}`}
              >
                <span className={underlineLabel}>{displayName}</span>
              </Link>
            )}
            {isNil(appliedAt) ? null : (
              <span className={styles.card_appliedAt}>
                <time dateTime={appliedAt}>{formatAppliedAt(appliedAt)}</time>
                に申請
              </span>
            )}
          </div>
          <ParticipantRoleBadge participant={participantType} />
        </div>

        {applicationMessage ? (
          <blockquote className={styles.card_message}>
            {applicationMessage}
          </blockquote>
        ) : null}

        {canReview && currentStatus === 'PENDING' ? (
          <div className={styles.card_actions}>
            <span id={noteId} className={styles.card_blockNote}>
              {isApproveBlocked ? 'プレイヤーの席が埋まっています' : null}
            </span>
            <Button
              type="button"
              size="sm"
              variant="subtle"
              status="secondary"
              className="group"
              onClick={() => setIsRejectDialogOpen(true)}
              disabled={isPending}
              aria-label={`${displayName}の申請を拒否する`}
            >
              <span className={underlineLabel}>拒否する</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="group"
              onClick={handleApproveClick}
              aria-disabled={isApproveBlocked || isPending || undefined}
              aria-describedby={isApproveBlocked ? noteId : undefined}
              aria-label={`${displayName}の申請を承認する`}
            >
              <span className={underlineLabelOnDark}>承認する</span>
            </Button>
          </div>
        ) : null}

        {currentStatus === 'CONFIRMED' ? (
          <Badge
            variant="success"
            className={styles.card_confirmed}
            icon={<Check size={14} weight="bold" aria-hidden="true" />}
          >
            承認済み
          </Badge>
        ) : null}

        {isNil(error) ? null : (
          <p id={errorId} role="alert" className={styles.card_errorMessage}>
            {error}
          </p>
        )}

        <ConfirmDialog
          tone="negative"
          open={isRejectDialogOpen}
          title={`${displayName}さんの申請を拒否しますか？`}
          description="拒否したあとで取り消すことはできません。"
          confirmLabel="拒否する"
          onOpenChange={({ open }) => setIsRejectDialogOpen(open)}
          onConfirm={handleReject}
        />
        {isNil(replacedKeeper) ? null : (
          <ConfirmDialog
            tone="negative"
            open={isReplaceDialogOpen}
            title="GMが入れ替わります"
            description={`今のGMの${replacedKeeper.nickname || replacedKeeper.userName}さんは参加から外れ、${displayName}さんが新しいGMになります。`}
            confirmLabel="承認する"
            onOpenChange={({ open }) => setIsReplaceDialogOpen(open)}
            onConfirm={handleApprove}
          />
        )}
      </article>
    </Card>
  );
};

export type { ApplicationCardProps };
