'use client';

import { useId, useOptimistic, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { createCommentAction } from '../../actions';
import {
  COMMENT_FAILED_MESSAGE,
  COMMENT_UNCONFIRMED_MESSAGE,
} from '../../messages';
import { type CommentFormValues, commentFormSchema } from '../schema';
import * as styles from './commentStyles';
import { DetailLoadError } from './DetailLoadError';

import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Textarea } from '@/components/elements/textarea';
import { useAuth } from '@/context';
import { Roles } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { parseTimestamp } from '@/lib/dateTime';
import { formatCompactDateJst } from '@/lib/formatters';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';
import { userNickname } from '@/lib/withdrawnUser';

import type { CommentWithUser } from '../../interface';

const parseCommentDraft = (value: unknown) =>
  commentFormSchema.safeParse(value).data;

type CommentSectionProps = {
  feedbackId: string;
  /** 取得できなかったときは null */
  comments: CommentWithUser[] | null;
  isLoggedIn: boolean;
};

export const CommentSection = ({
  feedbackId,
  comments,
  isLoggedIn,
}: CommentSectionProps) => {
  const headingId = useId();
  const { user } = useAuth();
  const isModerator = user?.role === Roles.MODERATOR.value;
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** 送れたかどうかが分からないコメント。同じ内容を送り直すときは同じ ID を使い、二重に足さない */
  const unconfirmed = useRef<{ id: string; content: string } | null>(null);
  const hasLoadError = isNil(comments);
  const sortedComments = (comments ?? []).toSorted(
    (first, second) =>
      parseTimestamp(first.createdAt).getTime() -
      parseTimestamp(second.createdAt).getTime(),
  );
  // 端末の時計がずれていても送ったコメントが最後に出るよう、並べたあとに足す
  const [displayedComments, addOptimisticComment] = useOptimistic(
    sortedComments,
    (current, newComment: CommentWithUser) => [...current, newComment],
  );

  const authorBadgeId = useId();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CommentFormValues>({
    resolver: zodResolver(commentFormSchema),
    defaultValues: { content: '' },
  });

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `feedback-comment:${feedbackId}`,
    parse: parseCommentDraft,
    onRestore: ({ content }) => setValue('content', content),
  });

  /** 送れなかった内容を入力欄に戻す */
  const restoreContent = (content: string, message: string) => {
    setValue('content', content);
    setSubmitError(message);
  };

  const onSubmit = ({ content }: CommentFormValues) => {
    setSubmitError(null);
    setValue('content', '');

    startTransition(async () => {
      const createdAt = new Date().toISOString();
      addOptimisticComment({
        commentId: `temp-${createdAt}`,
        feedbackId,
        userId: user?.userId ?? '',
        content,
        isOfficial: isModerator,
        createdAt,
        updatedAt: createdAt,
        user: {
          userId: user?.userId ?? '',
          nickname: user?.nickname ?? '',
          image: user?.avatar ?? null,
        },
      });

      const firstId =
        unconfirmed.current?.content === content
          ? unconfirmed.current.id
          : ulid();
      const { id, result } = await sendNewRow(firstId, (commentId) =>
        confirmRepeatableSave(() =>
          createCommentAction(feedbackId, content, commentId),
        ),
      );
      unconfirmed.current = result?.success ? null : { id, content };
      if (isNil(result)) {
        restoreContent(content, COMMENT_UNCONFIRMED_MESSAGE);
      } else if (result.success) {
        removeDraft();
      } else if (isLoginExpired(result.error)) {
        setValue('content', content);
        keepDraftForLogin(COMMENT_FAILED_MESSAGE, { content }, submitButtonRef);
      } else {
        restoreContent(content, result.error.message);
      }
    });
  };

  return (
    <section className={styles.commentSection} aria-labelledby={headingId}>
      <div className={styles.commentSection_header}>
        <h2 id={headingId} className={browseDetailSectionTitle}>
          コメント
        </h2>
        {hasLoadError ? null : (
          <Badge size="sm" variant="muted">
            {displayedComments.length}件
          </Badge>
        )}
      </div>

      {hasLoadError ? <DetailLoadError subject="コメント" /> : null}
      {displayedComments.length === 0 ? (
        hasLoadError ? null : (
          <p className={styles.commentSection_help}>まだコメントはありません</p>
        )
      ) : (
        <ol className={styles.commentList}>
          {displayedComments.map((comment) => (
            <Card asChild key={comment.commentId} padding="md" radius="md">
              <li>
                <div className={styles.commentCard_inner}>
                  <Avatar
                    {...(!comment.isOfficial && comment.user?.image
                      ? { src: comment.user.image }
                      : {})}
                    {...(comment.isOfficial ? { fallback: '運' } : {})}
                    size="md"
                  />
                  <div className={styles.commentCard_body}>
                    <div className={styles.commentCard_header}>
                      {comment.isOfficial ? (
                        <Badge size="xs" variant="subtle">
                          運営チーム
                        </Badge>
                      ) : (
                        <strong className={styles.commentCard_nickname}>
                          {userNickname(comment.user)}
                        </strong>
                      )}
                      <time
                        className={styles.commentCard_date}
                        dateTime={comment.createdAt}
                      >
                        {formatCompactDateJst(comment.createdAt)}
                      </time>
                    </div>
                    <p className={styles.commentCard_content}>
                      {comment.content}
                    </p>
                  </div>
                </div>
              </li>
            </Card>
          ))}
        </ol>
      )}

      {isLoggedIn ? (
        <Card padding="md" radius="md">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className={styles.commentForm}
          >
            <Textarea
              {...register('content')}
              aria-label="コメント"
              focusStyle="field"
              aria-invalid={Boolean(errors.content)}
              placeholder="例: スマホの募集一覧でも、同じことが起きました"
              rows={3}
              maxLength={1000}
              // 送れなかったときに内容を戻すので、待つ間に書いたものを上書きしない
              readOnly={isPending}
            />
            <FieldError error={errors.content} />
            {submitError ? (
              <p className={styles.commentForm_error} role="alert">
                {submitError}
              </p>
            ) : null}
            <div className={styles.commentForm_actions}>
              {isModerator ? (
                <span id={authorBadgeId}>
                  <Badge size="xs" variant="subtle">
                    運営チーム
                  </Badge>
                </span>
              ) : null}
              <Button
                ref={submitButtonRef}
                type="submit"
                aria-describedby={isModerator ? authorBadgeId : undefined}
                status="primary"
                size="md"
                disabled={isPending}
                loading={isPending}
                loadingText="送信中..."
              >
                コメントする
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
    </section>
  );
};
