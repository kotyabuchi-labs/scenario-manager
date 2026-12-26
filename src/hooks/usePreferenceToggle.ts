import { useOptimistic, useTransition } from 'react';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  isLoginExpired,
  type SaveFailure,
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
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
      try {
        const result = await onToggle(nextValue);
        if (result.success) onSaved(nextValue);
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
      } catch {
        addMessage('danger', UNKNOWN_SAVE_OUTCOME, operation);
      }
    });
  };

  return { pressed, isPending, toggle };
};
