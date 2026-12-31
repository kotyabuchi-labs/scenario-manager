'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { setTemplateSharedAction } from '../actions';
import { ShareFields } from './ShareFields';
import * as styles from './styles';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { Modal } from '@/components/elements/modal';
import {
  isLoginExpired,
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

const SHARE_FAILED_SUMMARY = '共有の設定を変えられませんでした';

type ShareTemplateDialogProps = {
  templateId: string;
  /** 共有中の ID。共有していなければ null */
  shareId: string | null;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onShareIdChange: (shareId: string | null) => void;
};

/** テンプレートの共有を始めるか止め、共有中はリンクと ID を渡す。 */
export const ShareTemplateDialog = ({
  templateId,
  shareId,
  open,
  onOpenChange,
  onShareIdChange,
}: ShareTemplateDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [isShared, setIsShared] = useOptimistic(!isNil(shareId));
  const [error, setError] = useState<string | null>(null);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const handleSharedChange = ({ checked }: { checked: boolean }) => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      setIsShared(checked);
      try {
        const result = await setTemplateSharedAction(templateId, checked);
        if (result.success) {
          onShareIdChange(result.data.shareId);
        } else if (isLoginExpired(result.error)) {
          onOpenChange({ open: false });
          showLoginExpired(SHARE_FAILED_SUMMARY);
        } else {
          setError(
            'reason' in result.error
              ? saveFailureMessage(SHARE_FAILED_SUMMARY, result.error)
              : result.error.message,
          );
        }
      } catch {
        setError(UNKNOWN_SAVE_OUTCOME);
      }
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => setError(null)}
      title="テンプレートを共有"
      alert={error}
      // 閉じたあとに失敗すると、変わらなかったことに気づけない
      dismissible={!isPending}
      initialFocus="close"
    >
      <div className={styles.share}>
        <LabeledSwitch
          label="リンクと ID で共有"
          checked={isShared}
          onCheckedChange={handleSharedChange}
        />
        {isShared && !isNil(shareId) ? <ShareFields shareId={shareId} /> : null}
        <output className={styles.hint}>
          {isShared && isNil(shareId) ? 'リンクと ID を作っています…' : null}
        </output>
      </div>
    </Modal>
  );
};

export type { ShareTemplateDialogProps };
