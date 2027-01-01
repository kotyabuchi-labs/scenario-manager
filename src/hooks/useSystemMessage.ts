import { useCallback } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';

import {
  type MessageLevel,
  systemMessageActionsAtom,
  systemMessagesAtom,
} from '@/store/systemMessage';

import type { ReactNode } from 'react';

/**
 * システムメッセージの一覧を取得するフック（読み取り専用）
 * メッセージの変更を監視するため、表示コンポーネントで使用する
 */
export const useSystemMessages = () => {
  return useAtomValue(systemMessagesAtom);
};

/**
 * システムメッセージを操作するためのフック（書き込み専用）
 * 操作の結果を知らせるときは、操作の名前を operation に渡し、始めるときに clearOperation を呼ぶ。
 * やり直したときに前の失敗が残らない（common.notice.retry-replaces）。
 * atom を購読しないため、メッセージ変更による再レンダリングが発生しない
 */
export const useSystemMessageActions = () => {
  const dispatch = useSetAtom(systemMessageActionsAtom);

  const addMessage = useCallback(
    (level: MessageLevel, message: string, operation?: string) => {
      dispatch({ type: 'add', level, message, operation });
    },
    [dispatch],
  );

  /** 文の下に、次の行動のボタンを添える */
  const addMessageWithNextStep = useCallback(
    (
      level: MessageLevel,
      message: string,
      operation: string,
      nextStep: ReactNode,
    ) => {
      dispatch({ type: 'add', level, message, operation, nextStep });
    },
    [dispatch],
  );

  const removeMessage = useCallback(
    (id: string) => {
      dispatch({ type: 'remove', id });
    },
    [dispatch],
  );

  const clearOperation = useCallback(
    (operation: string) => {
      dispatch({ type: 'removeByOperation', operation });
    },
    [dispatch],
  );

  return { addMessage, addMessageWithNextStep, removeMessage, clearOperation };
};
