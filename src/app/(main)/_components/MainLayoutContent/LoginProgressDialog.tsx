import { useState } from 'react';
import { SpinnerGapIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';

type LoginProgressDialogProps = {
  /** 認証に使っている方法。認証の途中でなければ null */
  provider: LoginProvider | null;
  /** 認証が終わり、戻り先の画面へ切り替えている */
  isMoving: boolean;
  onCancel: () => void;
};

/** ログインが終わるまで、後ろの画面をぼかして操作させない。 */
export const LoginProgressDialog = ({
  provider,
  isMoving,
  onCancel,
}: LoginProgressDialogProps) => {
  const isOpen = !isNil(provider);
  // 閉じる動きの間に文言とボタンが変わらないよう、開いていたときの方法と段階を残す
  const [isMovingShown, setIsMovingShown] = useState(isMoving);
  const [providerShown, setProviderShown] = useState(provider ?? 'discord');
  if (isOpen && isMovingShown !== isMoving) setIsMovingShown(isMoving);
  if (isOpen && providerShown !== provider) setProviderShown(provider);

  return (
    <Modal
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) onCancel();
      }}
      title={`${LOGIN_PROVIDER_NAMES[providerShown]}でログイン中`}
      size="sm"
      dismissible={!isMoving}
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
