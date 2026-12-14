import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { ModalDismissButton } from '@/components/elements/modal';

type SignupDetailsFooterProps = {
  formId: string;
  isSubmitting: boolean;
  onBack: () => void;
  onSkip: () => void;
};

export const SignupDetailsFooter = ({
  formId,
  isSubmitting,
  onBack,
  onSkip,
}: SignupDetailsFooterProps) => (
  <div className={styles.footerButtons}>
    <ModalDismissButton onClick={onBack} disabled={isSubmitting}>
      戻る
    </ModalDismissButton>
    <div className={styles.footerActions}>
      <ModalDismissButton onClick={onSkip} disabled={isSubmitting}>
        スキップ
      </ModalDismissButton>
      <Button
        type="submit"
        form={formId}
        loading={isSubmitting}
        loadingText="登録中..."
      >
        登録する
      </Button>
    </div>
  </div>
);
