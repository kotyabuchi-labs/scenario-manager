import { ArrowRight } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { ModalDismissButton } from '@/components/elements/modal';

type SignupDetailsFooterProps = {
  formId: string;
  onBack: () => void;
  onSkip: () => void;
};

export const SignupDetailsFooter = ({
  formId,
  onBack,
  onSkip,
}: SignupDetailsFooterProps) => (
  <div className={styles.footerButtons}>
    <ModalDismissButton onClick={onBack}>戻る</ModalDismissButton>
    <div className={styles.footerActions}>
      <ModalDismissButton onClick={onSkip}>スキップ</ModalDismissButton>
      <Button
        type="submit"
        form={formId}
        suffix={<ArrowRight size={16} aria-hidden />}
      >
        次へ
      </Button>
    </div>
  </div>
);
