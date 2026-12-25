import { useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';

import { useSystemMessageActions } from './useSystemMessage';

import { logout } from '@/app/(auth)/logout/actions';

const LOGOUT_OPERATION = 'logout';
const LOGOUT_FAILED_MESSAGE =
  'ログアウトに失敗しました。時間をおいてもう一度お試しください';

/** ログアウトする。失敗したら今の画面に留まって知らせる。 */
export const useLogout = () => {
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();

  const handleLogout = () => {
    clearOperation(LOGOUT_OPERATION);
    startTransition(async () => {
      try {
        const result = await logout();
        if (!result.success)
          addMessage('danger', LOGOUT_FAILED_MESSAGE, LOGOUT_OPERATION);
      } catch (error) {
        // 成功したときの redirect は、画面を移す合図として投げられる
        unstable_rethrow(error);
        addMessage('danger', LOGOUT_FAILED_MESSAGE, LOGOUT_OPERATION);
      }
    });
  };

  return { isPending, handleLogout };
};
