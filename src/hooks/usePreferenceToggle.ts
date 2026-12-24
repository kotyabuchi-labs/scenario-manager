import { useOptimistic, useTransition } from 'react';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { type SaveFailure, saveFailureMessage } from '@/lib/saveFailureMessage';

import type { Result } from '@/types/result';

type PreferenceToggleOptions = {
  value: boolean;
  onToggle: (nextValue: boolean) => Promise<Result<void, SaveFailure>>;
  onSaved: (savedValue: boolean) => void;
  /** 保存できなかったことを知らせる文 */
  errorMessage: string;
  isLoggedIn: boolean;
  loginMessage: string;
};

/** 保存中は押下状態を先に反映し、失敗時は確定済みの値に戻して画面上部で知らせる。 */
export const usePreferenceToggle = ({
  value,
  onToggle,
  onSaved,
  errorMessage,
  isLoggedIn,
  loginMessage,
}: PreferenceToggleOptions) => {
  const [pressed, setPressed] = useOptimistic(value);
  const [isPending, startTransition] = useTransition();
  const { addMessage } = useSystemMessageActions();
  const openAuthPrompt = useAuthPrompt();

  const toggle = () => {
    if (!isLoggedIn) {
      openAuthPrompt({ message: loginMessage });
      return;
    }
    if (isPending) return;

    const nextValue = !pressed;
    startTransition(async () => {
      setPressed(nextValue);
      try {
        const result = await onToggle(nextValue);
        if (result.success) onSaved(nextValue);
        else
          addMessage('danger', saveFailureMessage(errorMessage, result.error));
      } catch {
        addMessage('danger', errorMessage);
      }
    });
  };

  return { pressed, isPending, toggle };
};
