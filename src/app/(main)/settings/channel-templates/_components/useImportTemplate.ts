import { useRef, useState, useTransition } from 'react';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  importSharedTemplateAction,
  previewSharedTemplateAction,
} from '../actions';
import {
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
  SHARED_TEMPLATE_READ_FAILED_SUMMARY,
  TEMPLATE_IMPORT_FAILED_SUMMARY,
} from '../messages';
import { describeFailure } from './describeFailure';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import {
  isLoginExpired,
  type SaveFailure,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

import type { OpenedShareLink, SharedChannelTemplate } from '../interface';
import type { ShareInput } from '../schema';

type OpenedTemplate = {
  input: string;
  template: SharedChannelTemplate;
  /** 追加する写しの ID。送り直しても2つにならないよう、内容を見た時点で決める */
  copyId: string;
};

type UseImportTemplateOptions = {
  /** 開いた共有リンク。あれば、その内容か失敗から始める */
  shareLink: OpenedShareLink | null;
  onLoginExpired: () => void;
  /** 閉じたあとに、入力も空に戻すとき */
  onReset: () => void;
  onImported: (templateId: string) => void;
};

/** 共有されたテンプレートの内容を見て、自分のテンプレートに追加する。 */
export const useImportTemplate = ({
  shareLink,
  onLoginExpired,
  onReset,
  onImported,
}: UseImportTemplateOptions) => {
  const [isPending, startTransition] = useTransition();
  const [opened, setOpened] = useState<OpenedTemplate | null>(() =>
    shareLink?.result.success
      ? {
          input: shareLink.input,
          template: shareLink.result.data,
          copyId: ulid(),
        }
      : null,
  );
  const [error, setError] = useState<string | null>(
    isNil(shareLink) || shareLink.result.success
      ? null
      : shareLink.result.error.message,
  );
  const isKept = useRef(false);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const showFailure = (summary: string, failure: SaveFailure) => {
    if (isLoginExpired(failure)) {
      // ログインのあとに続きから始められるよう、閉じても内容を残す
      isKept.current = true;
      onLoginExpired();
      showLoginExpired(summary);
      return;
    }
    setError(describeFailure(summary, failure));
  };

  const open = ({ input }: ShareInput) => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await previewSharedTemplateAction(input);
        if (result.success) {
          setOpened({ input, template: result.data, copyId: ulid() });
        } else {
          showFailure(SHARED_TEMPLATE_READ_FAILED_SUMMARY, result.error);
        }
      } catch {
        setError(SHARED_TEMPLATE_READ_FAILED_MESSAGE);
      }
    });
  };

  const add = () => {
    if (isPending || isNil(opened)) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await importSharedTemplateAction(
          opened.input,
          opened.copyId,
        );
        if (result.success) {
          onImported(opened.copyId);
        } else {
          showFailure(TEMPLATE_IMPORT_FAILED_SUMMARY, result.error);
        }
      } catch {
        setError(UNKNOWN_SAVE_OUTCOME);
      }
    });
  };

  const reset = () => {
    if (isKept.current) {
      isKept.current = false;
      return;
    }
    setOpened(null);
    setError(null);
    onReset();
  };

  return {
    template: opened?.template ?? null,
    error,
    isPending,
    /** 直し始めたら、前に送った内容についての失敗を消す */
    clearError: () => setError(null),
    open,
    add,
    reset,
  };
};
