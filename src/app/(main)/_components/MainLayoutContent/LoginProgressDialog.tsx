import { useState } from 'react';
import { SpinnerGapIcon } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Modal, ModalDismissButton } from '@/components/elements/modal';

type LoginProgressDialogProps = {
  /** 別ウィンドウでの認証を待っている */
  isWaiting: boolean;
  /** 認証が終わり、戻り先の画面へ切り替えている */
  isMoving: boolean;
  onCancel: () => void;
};

/** ログインが終わるまで、後ろの画面をぼかして操作させない。 */
export const LoginProgressDialog = ({
  isWaiting,
  isMoving,
  onCancel,
}: LoginProgressDialogProps) => {
  const isOpen = isWaiting || isMoving;
  // 閉じる動きの間に文言とボタンが変わらないよう、開いていたときの段階を残す
  const [isMovingShown, setIsMovingShown] = useState(isMoving);
  if (isOpen && isMovingShown !== isMoving) setIsMovingShown(isMoving);

  return (
    <Modal
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) onCancel();
      }}
      title="Discordでログイン中"
      size="sm"
      dismissible={isWaiting}
      showCloseButton={false}
      description={
        <output className={styles.loginProgress_status}>
          {/* 隣の文で伝わるので飾り。共通の Spinner は名前を持ち、台帳の抽出器も追えない */}
          <SpinnerGapIcon
            className={styles.loginProgress_icon}
            weight="bold"
            aria-hidden="true"
          />
          <span>
            {isMovingShown
              ? '画面を切り替えています。'
              : '開いたウィンドウでログインを続けてください。'}
          </span>
        </output>
      }
      footer={
        isMovingShown ? null : (
          <ModalDismissButton onClick={() => onCancel()}>
            キャンセル
          </ModalDismissButton>
        )
      }
    >
      {null}
    </Modal>
  );
};

export type { LoginProgressDialogProps };
