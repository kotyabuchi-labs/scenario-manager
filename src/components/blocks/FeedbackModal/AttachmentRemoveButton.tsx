import { X } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import type { Ref } from 'react';

type AttachmentRemoveButtonProps = {
  /** 何を外すか（例: スクリーンショットを外す） */
  label: string;
  /** 外すものの説明の id。フォーカスが移ったときに、続けて読み上げる */
  describedBy?: string;
  disabled: boolean;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
};

/** 添えたものを外すボタン。画像の枠（position: relative）の右上の角に重ねる。 */
export const AttachmentRemoveButton = ({
  label,
  describedBy,
  disabled,
  onClick,
  ref,
}: AttachmentRemoveButtonProps) => (
  <button
    ref={ref}
    type="button"
    aria-label={label}
    aria-describedby={describedBy}
    disabled={disabled}
    className={styles.attachmentRemoveButton}
    onClick={onClick}
  >
    <X size={12} weight="bold" aria-hidden />
  </button>
);
