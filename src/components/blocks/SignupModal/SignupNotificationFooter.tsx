import { isNil } from 'ramda';

import * as styles from './styles';

import { DiscordDmAnswerButtons } from '@/components/blocks/DiscordDmConsent';
import { ModalDismissButton } from '@/components/elements/modal';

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
}: SignupNotificationFooterProps) => (
  <div className={styles.footerButtons}>
    <ModalDismissButton onClick={onBack} disabled={!isNil(submittingAnswer)}>
      戻る
    </ModalDismissButton>
    <DiscordDmAnswerButtons
      submittingAnswer={submittingAnswer}
      loadingText="登録中..."
      onAnswer={onAnswer}
    />
  </div>
);
