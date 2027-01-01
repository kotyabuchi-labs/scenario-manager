import { useOptimistic, useTransition } from 'react';
import { isNil } from 'ramda';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import {
  isLoginExpired,
  type SaveFailure,
  saveFailureMessage,
} from '@/lib/saveFailureMessage';

import type { Result } from '@/types/result';

type PreferenceToggleOptions = {
  /** 操作の名前（対象ごとに分ける）。やり直したら、同じ操作の前の失敗を消す */
  operation: string;
  value: boolean;
  onToggle: (nextValue: boolean) => Promise<Result<void, SaveFailure>>;
  onSaved: (savedValue: boolean) => void;
  /** 保存できなかったことを知らせる文 */
  errorMessage: string;
  /** 保存できたか確認できなかったことを知らせる文 */
  unknownMessage: string;
  isLoggedIn: boolean;
  loginMessage: string;
};

/** 保存中は押下状態を先に反映し、失敗時は確定済みの値に戻して画面上部で知らせる。ログインが切れていたら、ログインの案内を開く。 */
export const usePreferenceToggle = ({
  operation,
  value,
  onToggle,
  onSaved,
  errorMessage,
  unknownMessage,
  isLoggedIn,
  loginMessage,
}: PreferenceToggleOptions) => {
  const [pressed, setPressed] = useOptimistic(value);
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const openAuthPrompt = useAuthPrompt();

  const toggle = () => {
    if (!isLoggedIn) {
      openAuthPrompt({ message: loginMessage });
      return;
    }
    if (isPending) return;

    const nextValue = !pressed;
    clearOperation(operation);
    startTransition(async () => {
      setPressed(nextValue);
      const result = await confirmRepeatableSave(() => onToggle(nextValue));
      if (isNil(result)) addMessage('danger', unknownMessage, operation);
      else if (result.success) onSaved(nextValue);
      else if (isLoginExpired(result.error))
        openAuthPrompt(
          createLoginExpiredRequest(errorMessage, { isInputKept: false }),
        );
      else
        addMessage(
          'danger',
          saveFailureMessage(errorMessage, result.error),
          operation,
        );
    });
  };

  return { pressed, isPending, toggle };
};
