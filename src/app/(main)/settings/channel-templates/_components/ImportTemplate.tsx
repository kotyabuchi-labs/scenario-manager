'use client';

import { useState } from 'react';
import { DownloadSimple } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { savedTemplateHref } from '../searchParams';
import { ImportTemplateDialog } from './ImportTemplateDialog';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { canLeave } from '@/lib/leaveGuard';

import type { OpenedShareLink } from '../interface';

type ImportTemplateProps = {
  /** 開いた共有リンク。あれば、ダイアログを開いた状態から始める */
  shareLink: OpenedShareLink | null;
  isLimitReached: boolean;
  onImported: (templateId: string) => void;
};

/** 共有されたテンプレートを取り込むダイアログと、それを開くボタン。 */
export const ImportTemplate = ({
  shareLink,
  isLimitReached,
  onImported,
}: ImportTemplateProps) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(!isNil(shareLink));

  const handleOpenChange = ({ open }: { open: boolean }) => {
    setIsOpen(open);
    // 閉じたあとに読み込み直しても、もう一度開かないようにする
    if (!open && !isNil(shareLink)) {
      window.history.replaceState(null, '', '/settings/channel-templates');
    }
  };

  const handleImported = (templateId: string) => {
    setIsOpen(false);
    onImported(templateId);
    const href = savedTemplateHref(templateId);
    // 共有リンクは履歴に残さない。戻ったときに、もう一度取り込む画面が開いてしまう
    const move = () =>
      isNil(shareLink) ? router.push(href) : router.replace(href);
    if (canLeave(move)) move();
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="subtle"
        status="secondary"
        className={styles.touchButton}
        prefix={<DownloadSimple aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
      >
        リンク・ID から取り込む
      </Button>
      <ImportTemplateDialog
        open={isOpen}
        onOpenChange={(details) => handleOpenChange(details)}
        shareLink={shareLink}
        isLimitReached={isLimitReached}
        onLoginExpired={() => setIsOpen(false)}
        onImported={(templateId) => handleImported(templateId)}
      />
    </>
  );
};

export type { ImportTemplateProps };
