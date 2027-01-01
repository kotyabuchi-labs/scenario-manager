import { useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import { logout } from '@/app/(auth)/logout/actions';
import { confirmSave } from '@/lib/confirmSave';
import { clearFormDrafts } from '@/lib/formDraft';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';
import { ok } from '@/types/result';

const LOGOUT_OPERATION = 'logout';

/** ログアウトを送る。成功したときの redirect は、画面を移す合図として投げられるので、成功の値として返す。 */
const sendLogout = async () => {
  try {
    return await logout();
  } catch (error) {
    try {
      unstable_rethrow(error);
    } catch (redirectSignal) {
      return ok(redirectSignal);
    }
    throw error;
  }
};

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
      const result = await confirmSave({ current: null }, '', sendLogout);
      if (result?.success) {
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
