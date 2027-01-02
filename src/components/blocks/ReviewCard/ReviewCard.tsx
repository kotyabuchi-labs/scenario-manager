'use client';

import { useEffect, useRef, useState } from 'react';
import { EyeSlash, PencilSimple, Trash } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { Rating } from '@/components/elements/rating';
import { formatCompactDateJst } from '@/lib/formatters';
import {
  userLabel,
  userNickname,
  WITHDRAWN_USER_NAME,
} from '@/lib/withdrawnUser';
import { underlineLabel } from '@/styles/interaction';

import type { ScenarioRow, UserReviewRow, UserRow } from '@/db/helpers';
import type { ReviewRole } from '@/lib/reviewRole';

type ReviewCardHeader =
  | {
      kind: 'author';
      /** 退会した人は null */
      user: Pick<UserRow, 'userName' | 'nickname' | 'image'> | null;
      role: ReviewRole;
    }
  | {
      kind: 'scenario';
      scenario: Pick<ScenarioRow, 'scenarioId' | 'name'> | null;
      role: ReviewRole;
    }
  /** 投稿した本人だけに見せる、自分のレビュー */
  | { kind: 'own' };

type ReviewCardProps = {
  header: ReviewCardHeader;
  review: Pick<
    UserReviewRow,
    'rating' | 'openComment' | 'spoilerComment' | 'createdAt'
  >;
  isHidden?: boolean;
  /** 閲覧している本人の投稿か。本人の投稿には、非表示・再表示のボタンを出さない */
  isOwn?: boolean;
  onToggleHidden?: () => void;
  /** 自分の投稿の編集・削除。渡したときだけボタンを出す */
  onEdit?: () => void;
  onDelete?: () => void;
  /** 保存中で、編集・削除を受け付けない */
  isBusy?: boolean;
};

const REVIEW_ROLE_LABELS = {
  GM: 'GMとして回した',
  PL: 'PLとして遊んだ',
};

/** 投稿者またはシナリオを見出しにし、星評価とレビュー本文を表示する。 */
export const ReviewCard = ({
  header,
  review: { rating, openComment, spoilerComment, createdAt },
  isHidden = false,
  isOwn = false,
  onToggleHidden,
  onEdit,
  onDelete,
  isBusy = false,
}: ReviewCardProps) => {
  const [isRevealed, setIsRevealed] = useState(false);
  const spoilerRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (isRevealed) spoilerRef.current?.focus();
  }, [isRevealed]);

  const postedDate = (
    <time dateTime={createdAt}>{formatCompactDateJst(createdAt)}</time>
  );

  const spoilerBadge = (
    <Badge size="sm" variant="subtle" icon={<EyeSlash aria-hidden="true" />}>
      ネタバレ
    </Badge>
  );

  return (
    <Card asChild className={styles.reviewCard} padding="none">
      <article
        tabIndex={-1}
        {...(header.kind === 'author'
          ? {
              'aria-label': isHidden
                ? '非表示中のレビュー'
                : `${userLabel(header.user)}のレビュー`,
            }
          : {})}
        {...(header.kind === 'own' ? { 'aria-label': 'あなたのレビュー' } : {})}
      >
        <div
          className={styles.reviewCard_header({
            singleLine: header.kind !== 'scenario',
          })}
        >
          {header.kind === 'scenario' ? (
            <div className={styles.reviewCard_scenario}>
              {isNil(header.scenario) ? (
                <span className={styles.reviewCard_title}>
                  シナリオ情報なし
                </span>
              ) : (
                <Link
                  href={`/scenarios/${header.scenario.scenarioId}`}
                  className={`group ${styles.reviewCard_title}`}
                >
                  <span className={underlineLabel}>{header.scenario.name}</span>
                </Link>
              )}
              <p className={styles.reviewCard_meta}>
                {!isNil(header.role)
                  ? `${REVIEW_ROLE_LABELS[header.role]}・`
                  : null}
                {postedDate}
              </p>
            </div>
          ) : (
            <div className={styles.reviewCard_author}>
              {header.kind === 'own' ? (
                <span className={styles.reviewCard_meta}>
                  あなたのレビュー・シナリオの詳細に公開中
                </span>
              ) : !isHidden ? (
                <>
                  <Avatar
                    src={header.user?.image ?? ''}
                    size="md"
                    initial={Array.from(userNickname(header.user))[0] ?? ''}
                    aria-hidden="true"
                  />
                  {isNil(header.user) ? (
                    <span className={styles.reviewCard_title}>
                      {WITHDRAWN_USER_NAME}
                    </span>
                  ) : (
                    <Link
                      href={`/users/@${header.user.userName}`}
                      className={`group ${styles.reviewCard_title}`}
                    >
                      <span className={underlineLabel}>
                        {header.user.nickname}
                      </span>
                    </Link>
                  )}
                  {!isNil(header.role) ? (
                    <Badge size="xs" variant="subtle">
                      {header.role}
                    </Badge>
                  ) : null}
                  <span className={styles.reviewCard_meta}>{postedDate}</span>
                </>
              ) : null}
              {header.kind === 'author' && !isOwn && onToggleHidden ? (
                <Button
                  type="button"
                  variant="ghost"
                  status="secondary"
                  size="xs"
                  className={`group ${styles.reviewCard_actionText}`}
                  aria-label={`${userLabel(header.user)}のレビューを${isHidden ? '再表示' : '非表示'}`}
                  onClick={onToggleHidden}
                >
                  <span className={underlineLabel}>
                    {isHidden ? '再表示' : '非表示'}
                  </span>
                </Button>
              ) : null}
              {isOwn && onEdit && onDelete ? (
                <div className={styles.reviewCard_ownActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    status="secondary"
                    size="xs"
                    className="group"
                    aria-label="自分のレビューを編集"
                    aria-disabled={isBusy}
                    onClick={onEdit}
                  >
                    <PencilSimple size={14} aria-hidden="true" />
                    <span className={underlineLabel}>編集</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    status="danger"
                    size="xs"
                    className="group"
                    aria-label="自分のレビューを削除"
                    aria-disabled={isBusy}
                    onClick={onDelete}
                  >
                    <Trash size={14} aria-hidden="true" />
                    <span className={underlineLabel}>削除</span>
                  </Button>
                </div>
              ) : null}
            </div>
          )}
          {!isNil(rating) ? (
            <div
              role="img"
              aria-label={`評価 ${rating} / 5`}
              className={styles.reviewCard_stars}
            >
              <Rating value={rating} readOnly size="sm" />
            </div>
          ) : null}
        </div>

        {isHidden ? (
          <p className={styles.reviewCard_hiddenMessage}>
            このコメントは非表示中です
          </p>
        ) : (
          <>
            {!isNil(openComment) ? (
              <p className={styles.reviewCard_commentText}>{openComment}</p>
            ) : null}
            {isNil(spoilerComment) ? null : isRevealed ? (
              <div className={styles.reviewCard_revealed}>
                {spoilerBadge}
                <p
                  ref={spoilerRef}
                  className={styles.reviewCard_commentText}
                  tabIndex={-1}
                >
                  {spoilerComment}
                </p>
              </div>
            ) : (
              <div className={styles.reviewCard_spoiler}>
                {spoilerBadge}
                <Button
                  type="button"
                  variant="subtle"
                  status="secondary"
                  size="xs"
                  className="group"
                  onClick={() => setIsRevealed(true)}
                >
                  <span className={underlineLabel}>表示する</span>
                </Button>
              </div>
            )}
          </>
        )}
      </article>
    </Card>
  );
};

export type { ReviewCardProps };
