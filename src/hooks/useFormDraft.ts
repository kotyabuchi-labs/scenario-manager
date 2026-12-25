import { useCallback, useEffect, useRef, useState } from 'react';
import { isNil } from 'ramda';

import { useSystemMessageActions } from './useSystemMessage';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { removeFormDraft, saveFormDraft, takeFormDraft } from '@/lib/formDraft';

const RESTORED_MESSAGE = 'ログインの前に入力していた内容を戻しました';

type FormDraftOptions<T> = {
  /** フォームの名前。編集のように対象があるときは、対象の ID も含める */
  name: string;
  /** 残した中身が、いまの入力欄に合うかを確かめる。合わなければ undefined を返す */
  parse: (value: unknown) => T | undefined;
  /** 戻すフォームを表示できるか。できない間は、残した入力をそのままにする */
  canRestore?: boolean;
  /** 戻せなかった入力があれば、もう一度してもらうことを続けて知らせる */
  getNote?: (draft: T) => string | undefined;
};

/**
 * ログインが切れて保存できなかった入力を、ログインし直したあとの画面に戻す。
 * draft は画面を開いた直後に1度だけ現れるので、現れたらフォームの中身を入れ替える。
 * parse と getNote は部品の外に置き、毎回同じものを渡す。
 */
export const useFormDraft = <T>({
  name,
  parse,
  canRestore = true,
  getNote,
}: FormDraftOptions<T>) => {
  const userId = useAuth().user?.userId;
  const { addMessage } = useSystemMessageActions();
  const openAuthPrompt = useAuthPrompt();
  const [draft, setDraft] = useState<T>();
  // ログインが切れると userId は無くなるので、入力していた人を覚えておく
  const ownerId = useRef<string>(undefined);

  useEffect(() => {
    // 同じ画面のまま本人がログインし直したときは、画面に残っている入力のほうが新しい
    if (!canRestore || isNil(userId) || ownerId.current === userId) return;
    ownerId.current = userId;
    const saved = parse(takeFormDraft(name, userId));
    if (isNil(saved)) return;
    setDraft(saved);
    const note = getNote?.(saved);
    addMessage(
      'info',
      isNil(note) ? RESTORED_MESSAGE : `${RESTORED_MESSAGE}。${note}`,
    );
  }, [name, userId, parse, canRestore, getNote, addMessage]);

  /** 入力を残して、ログインの案内を開く。summary には「〇〇できませんでした」を渡す */
  const keepDraftForLogin = useCallback(
    (summary: string, value: T) => {
      const isInputKept =
        !isNil(ownerId.current) && saveFormDraft(name, ownerId.current, value);
      openAuthPrompt(createLoginExpiredRequest(summary, { isInputKept }));
    },
    [name, openAuthPrompt],
  );
  const removeDraft = useCallback(() => removeFormDraft(name), [name]);

  return { draft, keepDraftForLogin, removeDraft };
};
