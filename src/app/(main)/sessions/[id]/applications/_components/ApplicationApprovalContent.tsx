'use client';

import { useEffect, useId, useOptimistic, useRef, useState } from 'react';
import { useQueryStates } from 'nuqs';
import { isNil } from 'ramda';

import {
  getApplicationOverview,
  getExpectedKeeper,
  type OptimisticStatus,
} from '../applicationOverview';
import { searchParamsParsers } from '../searchParams';
import * as styles from '../styles';
import { ApplicationCard } from './ApplicationCard';
import { ApplicationsSidePanel } from './ApplicationsSidePanel';
import { BulkRejectControl } from './BulkRejectControl';

import {
  canBulkReject,
  isEndedPhase,
} from '@/app/(main)/sessions/sessionPhase';
import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { ToggleGroup } from '@/components/elements/toggle-group';

import type { Route } from 'next';
import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from '../interface';
import type { ApplicationSearchParams } from '../searchParams';

type ApplicationApprovalContentProps = {
  sessionId: string;
  summary: ApplicationSessionSummary;
  applications: ApplicationWithUser[];
  backHref: Route;
};

type OptimisticAction = {
  userIds: readonly string[];
  status: OptimisticStatus;
};

// 共通部品は label が無いと value を読み上げるため、表示文字と同じ label を渡す。
const SORT_OPTIONS = (
  [
    { value: 'newest', label: '新しい順' },
    { value: 'oldest', label: '古い順' },
    { value: 'name', label: '名前順' },
  ] satisfies { value: ApplicationSearchParams['sort']; label: string }[]
).map((option) => ({ ...option, item: option.label }));

const EMPTY_TITLES = {
  all: '申請はありません',
  pending: '承認待ちの申請はありません',
  confirmed: '承認済みの申請はありません',
} satisfies Record<ApplicationSearchParams['status'], string>;

const EMPTY_OPTIMISTIC_STATUSES = new Map<string, OptimisticStatus>();

/** 参加申請の一覧とセッション要約を、URL と楽観的更新に同期して表示する。 */
export const ApplicationApprovalContent = ({
  sessionId,
  summary,
  applications,
  backHref,
}: ApplicationApprovalContentProps) => {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<{ message: string } | null>(null);
  // 一括拒否の失敗。object にして、同じ文言でもう一度失敗したときも見出しへ戻す
  const [bulkError, setBulkError] = useState<{ message: string } | null>(null);
  const [params, setParams] = useQueryStates(searchParamsParsers, {
    history: 'replace',
    scroll: false,
    shallow: true,
  });
  const [optimisticStatuses, updateOptimisticStatuses] = useOptimistic(
    EMPTY_OPTIMISTIC_STATUSES,
    (current, { userIds, status }: OptimisticAction) =>
      new Map([
        ...current,
        ...userIds.map((userId) => [userId, status] as const),
      ]),
  );

  const { status, sort, q } = params;
  const canReview = !isEndedPhase(summary.sessionPhase);
  const {
    counts,
    pendingUserIds,
    items,
    visibleCount,
    occupied,
    isPlayerSeatFull,
    spectatorCount,
  } = getApplicationOverview(applications, optimisticStatuses, params, summary);
  const keeper = getExpectedKeeper(
    applications,
    optimisticStatuses,
    summary.keeper,
  );

  // 操作したボタンは承認・拒否のあと一覧から消えるため、フォーカスを一覧の見出しへ移す。
  // 一括拒否は、失敗したときも見出しへ移す（どの申請のカードにも結び付かないため）。
  useEffect(() => {
    if (!isNil(notice) || !isNil(bulkError)) headingRef.current?.focus();
  }, [notice, bulkError]);

  return (
    <div className={styles.layoutContainer}>
      <div className={styles.pageGrid}>
        <ApplicationsSidePanel
          backHref={backHref}
          summary={summary}
          occupied={occupied}
          spectatorCount={spectatorCount}
          counts={counts}
          status={status}
          q={q}
          onStatusChange={(value) => void setParams({ status: value })}
          onSearchChange={(value) => void setParams({ q: value })}
        />

        <BrowsePanel layout="list" aria-labelledby={titleId}>
          <div className={styles.approval_content}>
            <BrowsePanelHeader
              id={titleId}
              headingRef={headingRef}
              level="h1"
              layout="list"
              title="参加申請"
              titleAddon={
                <span className={styles.approval_count}>
                  {`${visibleCount}件`}
                </span>
              }
              actions={
                <ToggleGroup
                  aria-label="並び替え"
                  className={styles.approval_sort}
                  items={SORT_OPTIONS}
                  value={sort}
                  onValueChange={({ value }) => {
                    const option = SORT_OPTIONS.find(
                      (item) => item.value === value,
                    );
                    if (!isNil(option)) void setParams({ sort: option.value });
                  }}
                />
              }
            />

            {canBulkReject(summary.sessionPhase) ? (
              <BulkRejectControl
                sessionId={sessionId}
                pendingCount={counts.pending}
                isReviewing={optimisticStatuses.size > 0}
                onSubmitStart={() => setBulkError(null)}
                onStart={() =>
                  updateOptimisticStatuses({
                    userIds: pendingUserIds,
                    status: 'REJECTED',
                  })
                }
                onSucceeded={(message) => setNotice({ message })}
                onFailed={(message) => setBulkError({ message })}
              />
            ) : null}

            {isNil(bulkError) ? null : (
              <p role="alert" className={styles.card_errorMessage}>
                {bulkError.message}
              </p>
            )}

            {visibleCount === 0 ? (
              <Card className={styles.approval_empty} padding="none">
                <strong className={styles.approval_emptyTitle}>
                  {q.trim()
                    ? '検索条件に一致する申請はありません'
                    : EMPTY_TITLES[status]}
                </strong>
                {q.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="subtle"
                    status="secondary"
                    onClick={() => void setParams({ q: '' })}
                  >
                    検索をクリア
                  </Button>
                ) : null}
              </Card>
            ) : null}

            {/* 絞り込みから外れた通信中の申請は hidden で残し、失敗したときにエラーを出す */}
            {items.length > 0 ? (
              <ul className={styles.approval_grid} hidden={visibleCount === 0}>
                {items.map(({ application, optimisticStatus, isVisible }) => (
                  <li key={application.userId} hidden={!isVisible}>
                    <ApplicationCard
                      application={application}
                      sessionId={sessionId}
                      optimisticStatus={optimisticStatus}
                      isPlayerSeatFull={isPlayerSeatFull}
                      canReview={canReview}
                      keeper={keeper}
                      onStatusChange={(userId, next) =>
                        updateOptimisticStatuses({
                          userIds: [userId],
                          status: next,
                        })
                      }
                      onSucceeded={(message) => setNotice({ message })}
                    />
                  </li>
                ))}
              </ul>
            ) : null}

            <output className={styles.approval_notice}>
              {notice?.message}
            </output>
          </div>
        </BrowsePanel>
      </div>
    </div>
  );
};
