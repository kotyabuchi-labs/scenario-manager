import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

import type { MouseEvent } from 'react';

type DiscordDmAnswerButtonsProps = {
  /** 送信中の回答。送信していない間は null。 */
  submittingAnswer: boolean | null;
  /** 送信中に、押したボタンに出す文。 */
  loadingText: string;
  onAnswer: (discordDmEnabled: boolean) => void;
};

/** DM 通知を受け取るかの2つの回答ボタン。押した時点で回答を送る。 */
export const DiscordDmAnswerButtons = ({
  submittingAnswer,
  loadingText,
  onAnswer,
}: DiscordDmAnswerButtonsProps) => {
  const handleAnswerClick =
    (discordDmEnabled: boolean) => (event: MouseEvent) => {
      // 直前の画面のボタンをダブルクリックした2回目を、DM の同意として扱わない
      if (event.detail > 1) return;
      onAnswer(discordDmEnabled);
    };

  return (
    <div className={styles.answerButtons}>
      {/* 押したボタンはフォーカスを保つため無効にせず、loading で再送だけを止める */}
      <Button
        type="button"
        variant="subtle"
        status="secondary"
        loading={submittingAnswer === false}
        loadingText={loadingText}
        disabled={submittingAnswer === true}
        onClick={handleAnswerClick(false)}
      >
        受け取らない
      </Button>
      <Button
        type="button"
        loading={submittingAnswer === true}
        loadingText={loadingText}
        disabled={submittingAnswer === false}
        onClick={handleAnswerClick(true)}
      >
        受け取る
      </Button>
    </div>
  );
};
