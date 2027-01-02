import { useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import { logout } from '@/app/(auth)/logout/actions';
import { settleRedirect } from '@/lib/confirmRedirect';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { clearFormDrafts } from '@/lib/formDraft';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';
import { discardBrowserSubscription } from '@/lib/webPush/browserPush';

const LOGOUT_OPERATION = 'logout';

/** ログアウトする。失敗したら今の画面に留まって知らせる。 */
export const useLogout = () => {
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();

  const handleLogout = () => {
    clearOperation(LOGOUT_OPERATION);
    // 同じ端末を使う次の人に、書きかけの入力を残さない
    clearFormDrafts();
    startTransition(async () => {
      // 済んでいるログアウトを送り直しても、同じようにトップへ移る
      const result = await confirmRepeatableSave(() =>
        settleRedirect(logout()),
      );
      if (result?.success) {
        // ログインが切れていると、サーバーの届け先が残る。ブラウザの側でも通知を止める
        await discardBrowserSubscription();
        unstable_rethrow(result.data);
        return;
      }
      addMessage(
        'danger',
        isNil(result)
          ? unconfirmedMessage('ログアウトできた')
          : result.error.message,
        LOGOUT_OPERATION,
      );
    });
  };

  return { isPending, handleLogout };
};
