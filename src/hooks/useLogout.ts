import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { clearFormDrafts } from '@/lib/formDraft';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';
import { discardBrowserSubscription } from '@/lib/webPush/browserPush';

const LOGOUT_OPERATION = 'logout';

/** ログアウトする。失敗したら今の画面に留まって知らせる。 */
export const useLogout = () => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();

  const handleLogout = () => {
    clearOperation(LOGOUT_OPERATION);
    // 同じ端末を使う次の人に、書きかけの入力を残さない
    clearFormDrafts();
    startTransition(async () => {
      // 済んでいるログアウトを送り直しても、同じようにトップへ移る
      const result = await confirmRepeatableSave(() =>
        save(api.viewer.logout.$post(), { refetch: 'none' }),
      );
      if (result?.success) {
        // ログインが切れていると、サーバーの届け先が残る。ブラウザの側でも通知を止める
        await discardBrowserSubscription();
        router.push('/');
        // 共通のレイアウトは移動では作り直されないので、ログインしていない内容で取り直す
        router.refresh();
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
