'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { createCommentAction } from '../../actions';
import { type CommentFormValues, commentFormSchema } from '../schema';
import * as styles from './commentStyles';

import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Textarea } from '@/components/elements/textarea';
import { useAuth } from '@/context';
import { Roles } from '@/db/enum';
import { formatCompactDateJst } from '@/lib/formatters';

import type { CommentWithUser } from '../../interface';

type CommentSectionProps = {
  feedbackId: string;
  comments: CommentWithUser[];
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
  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [optimisticComments, addOptimisticComment] = useOptimistic(
    comments,
    (current, newComment: CommentWithUser) => [...current, newComment],
  );
  const sortedComments = [...optimisticComments].sort(
    (first, second) =>
      Date.parse(first.createdAt) - Date.parse(second.createdAt),
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommentFormValues>({
    resolver: zodResolver(commentFormSchema),
    defaultValues: { content: '' },
  });

  const onSubmit = ({ content }: CommentFormValues) => {
    setSubmitError(null);

    startTransition(async () => {
      const createdAt = new Date().toISOString();
      addOptimisticComment({
        commentId: `temp-${createdAt}`,
        feedbackId,
        userId: user?.userId ?? '',
        content: content.trim(),
        isOfficial: isModerator,
        createdAt,
        updatedAt: createdAt,
        user: {
          userId: user?.userId ?? '',
          nickname: user?.nickname ?? '',
          image: user?.avatar ?? null,
        },
      });

      const result = await createCommentAction(feedbackId, content);
      if (result.success) {
        reset();
      } else {
        setSubmitError(result.error.message);
      }
    });
  };

  return (
    <section className={styles.commentSection} aria-labelledby={headingId}>
      <div className={styles.commentSection_header}>
        <h2 id={headingId} className={browseDetailSectionTitle}>
          コメント
        </h2>
        <Badge size="sm" variant="muted">
          {optimisticComments.length}件
        </Badge>
      </div>

      {sortedComments.length === 0 ? (
        <p className={styles.commentSection_help}>まだコメントはありません</p>
      ) : (
        <ol className={styles.commentList}>
          {sortedComments.map((comment) => (
            <Card asChild key={comment.commentId} padding="md" radius="md">
              <li>
                <div className={styles.commentCard_inner}>
                  <Avatar
                    {...(!comment.isOfficial && comment.user.image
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
                          {comment.user.nickname}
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
              placeholder="議論に参加したり、応援コメントを書きましょう..."
              rows={3}
              maxLength={1000}
            />
            <FieldError error={errors.content} />
            {submitError ? (
              <p className={styles.commentForm_error} role="alert">
                {submitError}
              </p>
            ) : null}
            <div className={styles.commentForm_actions}>
              {isModerator ? (
                <p className={styles.commentSection_help}>
                  運営として投稿すると「運営チーム」が付きます
                </p>
              ) : null}
              <Button
                type="submit"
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
