import { useRef, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { loadWithdrawalSessions, withdraw } from '../../withdrawalActions';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { settleRedirect } from '@/lib/confirmRedirect';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { clearFormDrafts } from '@/lib/formDraft';
import { settleSave, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { discardBrowserSubscription } from '@/lib/webPush/browserPush';

import type { WithdrawalSession } from '../../interface';

/** 退会の確認を開くたびに、退会で変わるセッションを読み込む。確認が済んだら退会を送る。 */
export const useWithdrawal = () => {
  const [isOpen, setIsOpen] = useState(false);
  /** 読み込むまでは null */
  const [sessions, setSessions] = useState<
    WithdrawalSession[] | 'failed' | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, startLoading] = useTransition();
  const [isPending, startWithdrawal] = useTransition();
  const { addMessage } = useSystemMessageActions();
  // 応答を受け取れないまま押し直しても、済んだ退会を見つけられるよう、送るたびに変えない
  const withdrawalId = useRef<string | null>(null);

  const fetchSessions = async () => {
    const result = await settleSave(loadWithdrawalSessions());
    setSessions(result?.success ? result.data : 'failed');
  };

  const load = () =>
    startLoading(async () => {
      await fetchSessions();
    });

  const setOpen = (open: boolean) => {
    setIsOpen(open);
    if (!open) return;
    setSessions(null);
    setError(null);
    load();
  };

  const submit = () => {
    if (isPending) return;
    if (sessions === null || sessions === 'failed') return;
    withdrawalId.current ??= ulid();
    const input = {
      withdrawalId: withdrawalId.current,
      confirmedCancelIds: sessions
        .filter(({ willCancel }) => willCancel)
        .map(({ sessionId }) => sessionId),
    };
    setError(null);
    startWithdrawal(async () => {
      const result = await confirmRepeatableSave(() =>
        settleRedirect(withdraw(input)),
      );
      if (result?.success) {
        // 同じ端末を使う次の人に、書きかけの入力と通知を残さない
        clearFormDrafts();
        await discardBrowserSubscription();
        addMessage('success', '退会しました');
        unstable_rethrow(result.data);
        return;
      }
      if (isNil(result)) {
        setError(unconfirmedMessage('退会できた'));
        return;
      }
      if ('isSessionsChanged' in result.error) {
        await fetchSessions();
      }
      setError(result.error.message);
    });
  };

  return {
    isOpen,
    setOpen,
    sessions,
    load,
    isLoading,
    submit,
    isPending,
    error,
  };
};
