import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { ModalDismissButton } from '@/components/elements/modal';

type SignupFinalDetailsFooterProps = {
  formId: string;
  isSubmitting: boolean;
  onBack: () => void;
};

/** DM 通知の手順が無い人は、追加情報の手順で登録する。 */
export const SignupFinalDetailsFooter = ({
  formId,
  isSubmitting,
  onBack,
}: SignupFinalDetailsFooterProps) => (
  <div className={styles.footerButtons}>
    <ModalDismissButton onClick={onBack} disabled={isSubmitting}>
      戻る
    </ModalDismissButton>
    <Button
      type="submit"
      form={formId}
      loading={isSubmitting}
      loadingText="登録中..."
      onClick={(event) => {
        // 前の手順の「次へ」をダブルクリックした2回目で登録しない
        if (event.detail > 1) event.preventDefault();
      }}
    >
      登録する
    </Button>
  </div>
);
