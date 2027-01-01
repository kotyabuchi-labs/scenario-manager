import { useRef, useState, useTransition } from 'react';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  importSharedTemplateAction,
  previewSharedTemplateAction,
} from '../actions';
import {
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
  TEMPLATE_IMPORT_FAILED_MESSAGE,
} from '../messages';
import { describeFailure } from './describeFailure';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type {
  OpenedShareLink,
  SharedChannelTemplate,
  SharedTemplateFailure,
} from '../interface';
import type { ShareInput } from '../schema';

type OpenedTemplate = {
  input: string;
  template: SharedChannelTemplate;
  /** 追加する写しの ID。送り直しても2つにならないよう、内容を見た時点で決める */
  copyId: string;
};

type ImportFailure = Pick<SharedTemplateFailure, 'message' | 'isNotFound'>;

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
  const [failure, setFailure] = useState<ImportFailure | null>(
    isNil(shareLink) || shareLink.result.success
      ? null
      : shareLink.result.error,
  );
  /** 結果が分からないままの追加。閉じて同じものを開き直しても、2つにならないようにする */
  const unconfirmed = useRef<Pick<OpenedTemplate, 'input' | 'copyId'> | null>(
    null,
  );
  const isKept = useRef(false);
  const { showLoginExpired } = useLoginExpiredPrompt();

  const showFailure = (summary: string, reason: SharedTemplateFailure) => {
    if (isLoginExpired(reason)) {
      // ログインのあとに続きから始められるよう、閉じても内容を残す
      isKept.current = true;
      onLoginExpired();
      showLoginExpired(summary);
      return;
    }
    setFailure({ ...reason, message: describeFailure(summary, reason) });
  };

  const open = ({ input }: ShareInput) => {
    if (isPending) return;
    setFailure(null);
    startTransition(async () => {
      try {
        const result = await previewSharedTemplateAction(input);
        if (result.success) {
          const copyId =
            unconfirmed.current?.input === input
              ? unconfirmed.current.copyId
              : ulid();
          setOpened({ input, template: result.data, copyId });
        } else {
          showFailure(SHARED_TEMPLATE_READ_FAILED_MESSAGE, result.error);
        }
      } catch {
        setFailure({ message: SHARED_TEMPLATE_READ_FAILED_MESSAGE });
      }
    });
  };

  const add = () => {
    if (isPending || isNil(opened)) return;
    setFailure(null);
    startTransition(async () => {
      const { id: copyId, result } = await sendNewRow(opened.copyId, (id) =>
        confirmRepeatableSave(() =>
          importSharedTemplateAction(opened.input, id),
        ),
      );
      // 待つ間に閉じていたら、開き直さない
      setOpened((current) => (isNil(current) ? null : { ...current, copyId }));
      if (isNil(result)) {
        unconfirmed.current = { input: opened.input, copyId };
        setFailure({ message: unconfirmedMessage('テンプレートを追加できた') });
      } else if (result.success) {
        unconfirmed.current = null;
        onImported(copyId);
      } else {
        showFailure(TEMPLATE_IMPORT_FAILED_MESSAGE, result.error);
      }
    });
  };

  const reset = () => {
    if (isKept.current) {
      isKept.current = false;
      return;
    }
    setOpened(null);
    setFailure(null);
    onReset();
  };

  // 見つからないときだけ、入力を直せば進める
  const isInputError = isNil(opened) && failure?.isNotFound === true;

  return {
    template: opened?.template ?? null,
    inputError: isInputError ? failure.message : null,
    error: isInputError ? null : (failure?.message ?? null),
    isPending,
    /** 直し始めたら、前に送った内容についての失敗を消す */
    clearFailure: () => setFailure(null),
    open,
    add,
    reset,
  };
};
