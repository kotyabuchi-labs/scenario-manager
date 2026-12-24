import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

type ProfileFormFooterProps = {
  /** 「更新する」で送信するフォームの id。フッターはフォームの外に置かれる。 */
  formId: string;
  status: {
    tone: 'neutral' | 'error' | 'dirty' | 'success';
    message: string;
  };
  isSaveBlocked: boolean;
  isResetBlocked: boolean;
  onReset: () => void;
};

/** 更新の状態を通知し、更新と変更の取り消しを行う。 */
export const ProfileFormFooter = ({
  formId,
  status,
  isSaveBlocked,
  isResetBlocked,
  onReset,
}: ProfileFormFooterProps) => (
  <div className={styles.footer}>
    <output className={styles.footer_status({ tone: status.tone })}>
      {status.message}
    </output>
    <div className={styles.footer_actions}>
      <Button
        type="button"
        variant="subtle"
        status="secondary"
        size="md"
        className={styles.footer_button}
        aria-disabled={isResetBlocked}
        onClick={() => {
          if (!isResetBlocked) onReset();
        }}
      >
        変更を取り消す
      </Button>
      <Button
        type="submit"
        form={formId}
        size="md"
        className={styles.footer_button}
        aria-disabled={isSaveBlocked}
      >
        更新する
      </Button>
    </div>
  </div>
);

export type { ProfileFormFooterProps };
