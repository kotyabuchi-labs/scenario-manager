'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { setTemplateSharedAction } from '../actions';
import { TEMPLATE_SHARE_FAILED_MESSAGE } from '../messages';
import { describeFailure } from './describeFailure';
import { ShareFields } from './ShareFields';
import { StopSharingDialog } from './StopSharingDialog';
import * as styles from './styles';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { Badge } from '@/components/elements/badge';
import { Modal } from '@/components/elements/modal';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

type ShareTemplateDialogProps = {
  templateId: string;
  /** 共有中の ID。共有していなければ null */
  shareId: string | null;
  /** 保存していない変更があるか。共有で渡るのは保存した内容だけ */
  hasUnsavedChanges: boolean;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onShareIdChange: (shareId: string | null) => void;
};

/** テンプレートの共有を始めるか止め、共有中はリンクと ID を渡す。 */
export const ShareTemplateDialog = ({
  templateId,
  shareId,
  hasUnsavedChanges,
  open,
  onOpenChange,
  onShareIdChange,
}: ShareTemplateDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [isShared, setIsShared] = useOptimistic(!isNil(shareId));
  const [isStopOpen, setIsStopOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const handleSharedChange = ({ checked }: { checked: boolean }) => {
    setError(null);
    // 渡したリンクと ID は元に戻せないので、オフは確かめてから
    if (!checked) {
      setIsStopOpen(true);
      return;
    }
    startTransition(async () => {
      setIsShared(true);
      const result = await confirmRepeatableSave(() =>
        setTemplateSharedAction(templateId, true),
      );
      if (isNil(result)) {
        setError(unconfirmedMessage('テンプレートを共有できた'));
      } else if (result.success) {
        onShareIdChange(result.data.shareId);
      } else if (isLoginExpired(result.error)) {
        onOpenChange({ open: false });
        showLoginExpired(TEMPLATE_SHARE_FAILED_MESSAGE);
      } else {
        setError(describeFailure(TEMPLATE_SHARE_FAILED_MESSAGE, result.error));
      }
    });
  };

  const handleStopped = () => {
    setIsStopOpen(false);
    onShareIdChange(null);
  };

  const handleLoginExpired = () => {
    setIsStopOpen(false);
    onOpenChange({ open: false });
  };

  return (
    <>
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
        <div className={styles.dialogBody}>
          <LabeledSwitch
            label="リンクか ID を知っている人に共有"
            checked={isShared}
            readOnly={isPending}
            onCheckedChange={handleSharedChange}
          />
          {isNil(shareId) ? null : (
            <>
              {hasUnsavedChanges ? (
                <output className={styles.share_notice}>
                  <Badge size="sm" variant="neutral">
                    未保存の変更は含まれません
                  </Badge>
                </output>
              ) : null}
              <ShareFields shareId={shareId} />
            </>
          )}
          <output className={styles.hint}>
            {isShared && isNil(shareId) ? 'リンクと ID を作っています…' : null}
          </output>
        </div>
      </Modal>
      {isNil(shareId) ? null : (
        <StopSharingDialog
          templateId={templateId}
          shareId={shareId}
          open={isStopOpen}
          onOpenChange={(details) => setIsStopOpen(details.open)}
          onLoginExpired={() => handleLoginExpired()}
          onStopped={() => handleStopped()}
        />
      )}
    </>
  );
};

export type { ShareTemplateDialogProps };
