'use client';

import { useId, useOptimistic } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { buildFeedbackIndexHref } from '../../feedbackSearchUrl';
import { isVotingOpen } from '../../helpers';
import { buildStatusProgress } from '../viewModel';
import { ActionSection } from './ActionSection';
import { AdminSection } from './AdminSection';
import { CommentSection } from './CommentSection';
import { DetailLoadError } from './DetailLoadError';
import { FeedbackDetailHeader } from './FeedbackDetailHeader';
import { FeedbackScreenshot } from './FeedbackScreenshot';
import { MergedFeedbacks } from './MergedFeedbacks';
import { StatusProgress } from './StatusProgress';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

import type { FeedbackDetail as FeedbackDetailData } from '../../interface';
import type { AdminSectionFormValues } from '../schema';

type FeedbackDetailProps = {
  feedback: FeedbackDetailData;
  isAuthor: boolean;
  isLoggedIn: boolean;
  isModerator: boolean;
  listQuery: string;
};

/** 投稿の見出し・本文・コメントと、対応の状況・管理者設定を組み立てる。 */
export const FeedbackDetail = ({
  feedback,
  isAuthor,
  isLoggedIn,
  isModerator,
  listQuery,
}: FeedbackDetailProps) => {
  const headingId = useId();
  const [displayFeedback, updateOptimistically] = useOptimistic(
    feedback,
    (current, update: AdminSectionFormValues & { changedAt: string }) => ({
      ...current,
      status: update.status,
      priority: update.priority,
      statusHistory:
        current.status === update.status
          ? current.statusHistory
          : [
              ...current.statusHistory,
              { status: update.status, changedAt: update.changedAt },
            ],
    }),
  );
  const paragraphs = feedback.description.trim().split(/\r?\n(?:[ \t]*\r?\n)+/);
  const listHref = buildFeedbackIndexHref(listQuery);
  const progress = buildStatusProgress(displayFeedback);

  return (
    <BrowsePanel
      layout="detail"
      detailLayout="withIntro"
      aria-labelledby={headingId}
    >
      <article>
        <div className={styles.detail_intro}>
          <div className={styles.detail_back}>
            <Button variant="ghost" status="secondary" size="sm" asChild>
              <Link href={listHref} scroll={false}>
                <ArrowLeft size={16} aria-hidden="true" />
                一覧に戻る
              </Link>
            </Button>
          </div>
          <FeedbackDetailHeader
            feedback={displayFeedback}
            headingId={headingId}
            isModerator={isModerator}
          />
          {isVotingOpen(displayFeedback.status) && isNil(feedback.hasVoted) ? (
            <DetailLoadError subject="投票の状態" />
          ) : null}
          <ActionSection
            feedbackId={feedback.feedbackId}
            isAuthor={isAuthor}
            isModerator={isModerator}
            status={displayFeedback.status}
            feedback={{
              category: feedback.category,
              title: feedback.title,
              description: feedback.description,
            }}
          />
        </div>
        <div className={styles.detail_body} data-browse-panel-detail-body>
          <div className={styles.detail_description}>
            {paragraphs.map((paragraph, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 本文は一括で置き換わり、同じ段落が複数回現れる場合がある。
              <p key={index}>{paragraph}</p>
            ))}
          </div>
          {isNil(feedback.screenshotUrl) ? null : (
            <FeedbackScreenshot
              key={feedback.screenshotUrl}
              url={feedback.screenshotUrl}
            />
          )}
          <MergedFeedbacks feedback={feedback} listQuery={listQuery} />
          <CommentSection
            feedbackId={feedback.feedbackId}
            comments={feedback.comments}
            isLoggedIn={isLoggedIn}
          />
        </div>
        <div className={styles.detail_aside} data-browse-panel-detail-aside>
          <StatusProgress progress={progress} listQuery={listQuery} />
          {isModerator ? (
            <AdminSection
              key={feedback.feedbackId}
              feedback={feedback}
              onOptimisticSave={(values) =>
                updateOptimistically({
                  ...values,
                  changedAt: new Date().toISOString(),
                })
              }
            />
          ) : null}
        </div>
      </article>
    </BrowsePanel>
  );
};
