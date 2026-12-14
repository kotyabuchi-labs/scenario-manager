'use client';

import { useId, useState } from 'react';
import { Clock } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import {
  CancelApplicationDialog,
  type CancelApplicationDialogProps,
} from '@/app/(main)/sessions/[id]/_components/CancelApplicationDialog';
import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';

import type { Ref } from 'react';

type RecruitmentApplyPendingProps = Pick<
  CancelApplicationDialogProps,
  'sessionId' | 'onCancel'
> & {
  isApplying: boolean;
  headingRef: Ref<HTMLHeadingElement>;
};

/** 承認待ちの案内と、申請を取り消すための確認ダイアログを表示する。 */
export const RecruitmentApplyPending = ({
  sessionId,
  isApplying,
  headingRef,
  onCancel,
}: RecruitmentApplyPendingProps) => {
  const headingId = useId();
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  return (
    <Card asChild padding="none">
      <section className={styles.card} aria-labelledby={headingId}>
        <div className={styles.pending_status}>
          <div className={styles.pending_heading}>
            <span className={styles.pending_icon} aria-hidden="true">
              <Clock size={20} />
            </span>
            <h2
              id={headingId}
              className={styles.card_title}
              tabIndex={-1}
              ref={headingRef}
            >
              参加申請の承認をお待ちください
            </h2>
          </div>
          <output
            className={styles.pending_description}
            aria-labelledby={headingId}
          >
            承認されると、このセッションが『セッション』の参加予定に入ります
          </output>
        </div>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="sm"
          className={styles.pending_cancel}
          disabled={isApplying}
          onClick={() => setIsCancelOpen(true)}
        >
          申請を取り消す
        </Button>
        <CancelApplicationDialog
          sessionId={sessionId}
          open={isCancelOpen}
          onOpenChange={({ open }) => setIsCancelOpen(open)}
          onCancel={onCancel}
        />
      </section>
    </Card>
  );
};
