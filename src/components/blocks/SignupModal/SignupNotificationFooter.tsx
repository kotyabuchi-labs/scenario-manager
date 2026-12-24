import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { ModalDismissButton } from '@/components/elements/modal';

import type { MouseEvent } from 'react';

type SignupNotificationFooterProps = {
  /** 登録中の回答。登録していない間は null。 */
  submittingAnswer: boolean | null;
  onBack: () => void;
  onAnswer: (discordDmEnabled: boolean) => void;
};

/** DM 通知の回答を選び、そのまま登録する。 */
export const SignupNotificationFooter = ({
  submittingAnswer,
  onBack,
  onAnswer,
}: SignupNotificationFooterProps) => {
  const isSubmitting = !isNil(submittingAnswer);

  const handleAnswerClick =
    (discordDmEnabled: boolean) => (event: MouseEvent) => {
      // 前の手順の「次へ」をダブルクリックした2回目を、DM の同意として扱わない
      if (event.detail > 1) return;
      onAnswer(discordDmEnabled);
    };

  return (
    <div className={styles.footerButtons}>
      <ModalDismissButton onClick={onBack} disabled={isSubmitting}>
        戻る
      </ModalDismissButton>
      <div className={styles.footerActions}>
        {/* 押したボタンはフォーカスを保つため無効にせず、loading で再送だけを止める */}
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          loading={submittingAnswer === false}
          loadingText="登録中..."
          disabled={submittingAnswer === true}
          onClick={handleAnswerClick(false)}
        >
          受け取らない
        </Button>
        <Button
          type="button"
          loading={submittingAnswer === true}
          loadingText="登録中..."
          disabled={submittingAnswer === false}
          onClick={handleAnswerClick(true)}
        >
          受け取る
        </Button>
      </div>
    </div>
  );
};
