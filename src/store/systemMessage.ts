import { atom } from 'jotai';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import type { ReactNode } from 'react';

/**
 * メッセージのレベル（種類）
 */
export type MessageLevel = 'success' | 'danger' | 'warning' | 'info';

/**
 * システムメッセージの型定義
 */
export type SystemMessage = {
  id: string;
  level: MessageLevel;
  message: string;
  createdAt: number;
  /** どの操作の結果か。同じ操作のメッセージは1つだけ残す */
  operation: string | undefined;
  /** 文の下に置く、次の行動のボタン */
  nextStep?: ReactNode;
};

/**
 * システムメッセージアクションの型定義
 */
export type SystemMessageAction =
  | {
      type: 'add';
      level: MessageLevel;
      message: string;
      operation: string | undefined;
      nextStep?: ReactNode;
    }
  | { type: 'remove'; id: string }
  | { type: 'removeByOperation'; operation: string };

/**
 * システムメッセージのリストを管理するatom
 */
export const systemMessagesAtom = atom<SystemMessage[]>([]);

/**
 * システムメッセージを操作するための統合atom
 * - add: メッセージを追加（操作の結果なら、同じ操作の前の結果と置き換える）
 * - remove: 指定IDのメッセージを削除
 * - removeByOperation: 指定した操作の結果のメッセージを削除
 */
export const systemMessageActionsAtom = atom(
  null,
  (get, set, action: SystemMessageAction) => {
    const currentMessages = get(systemMessagesAtom);

    switch (action.type) {
      case 'add': {
        const newMessage: SystemMessage = {
          id: ulid(),
          level: action.level,
          message: action.message,
          createdAt: Date.now(),
          operation: action.operation,
          nextStep: action.nextStep,
        };
        set(systemMessagesAtom, [
          ...currentMessages.filter(
            (msg) =>
              isNil(action.operation) || msg.operation !== action.operation,
          ),
          newMessage,
        ]);
        break;
      }
      case 'remove': {
        set(
          systemMessagesAtom,
          currentMessages.filter((msg) => msg.id !== action.id),
        );
        break;
      }
      case 'removeByOperation': {
        set(
          systemMessagesAtom,
          currentMessages.filter((msg) => msg.operation !== action.operation),
        );
        break;
      }
    }
  },
);
