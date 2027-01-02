import { useState } from 'react';
import { SpinnerGapIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import {
  Modal,
  ModalDismissButton,
  ScreenCoverMark,
} from '@/components/elements/modal';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';

type LoginProgressDialogProps = {
  /** 途中の認証。無ければ null */
  auth: {
    provider: LoginProvider;
    /** ログインではなく、ログイン中の利用者への連携 */
    isLinking: boolean;
  } | null;
  /** 認証が終わり、戻り先の画面へ切り替えている */
  isMoving: boolean;
  onCancel: () => void;
};

/** ログインや連携が終わるまで、後ろの画面をぼかして操作させない。 */
export const LoginProgressDialog = ({
  auth,
  isMoving,
  onCancel,
}: LoginProgressDialogProps) => {
  const isOpen = !isNil(auth);
  // 閉じる動きの間に文言とボタンが変わらないよう、開いていたときの方法と段階を残す
  const [isMovingShown, setIsMovingShown] = useState(isMoving);
  const [authShown, setAuthShown] = useState(auth);
  if (isOpen && isMovingShown !== isMoving) setIsMovingShown(isMoving);
  if (
    isOpen &&
    (authShown?.provider !== auth.provider ||
      authShown.isLinking !== auth.isLinking)
  )
    setAuthShown(auth);
  const isLinking = authShown?.isLinking ?? false;
  const name = LOGIN_PROVIDER_NAMES[authShown?.provider ?? 'discord'];

  return (
    <Modal
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) onCancel();
      }}
      title={isLinking ? `${name}を連携中` : `${name}でログイン中`}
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
              : `開いたウィンドウで${isLinking ? '' : 'ログインを'}続けてください。`}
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
      <ScreenCoverMark />
    </Modal>
  );
};

export type { LoginProgressDialogProps };
