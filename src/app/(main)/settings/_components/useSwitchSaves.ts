import { useOptimistic, useState } from 'react';
import { equals, isNil } from 'ramda';

import { NOTIFICATION_SAVE_FAILED_MESSAGE } from './schema';

import {
  saveFailureMessage,
  unconfirmedMessage,
} from '@/lib/saveFailureMessage';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';

type Change<Target extends string> = { target: Target; enabled: boolean };

/**
 * 並んだスイッチの表示を、保存の進み具合に合わせる。切り替えはその場で見せ、失敗したものは最後に保存した設定へ戻す。
 * 保存そのものは、使う側が `show` と `finish` の間で行う（保存先の Action を、台帳の抽出が追えるようにするため）。
 */
export const useSwitchSaves = <Target extends string>(
  received: Record<Target, boolean>,
) => {
  const [lastReceived, setLastReceived] = useState(received);
  const [saved, setSaved] = useState(received);
  // 別のタブなどで設定が変わり、画面が取り直されたら、いまの設定に合わせる
  if (!equals(lastReceived, received)) {
    setLastReceived(received);
    setSaved(received);
  }
  const [{ enabled, saving }, showChange] = useOptimistic(
    { enabled: saved, saving: {} as Partial<Record<Target, boolean>> },
    (current, change: Change<Target>) => ({
      enabled: { ...current.enabled, [change.target]: change.enabled },
      saving: { ...current.saving, [change.target]: true },
    }),
  );
  const [failures, setFailures] = useState<Partial<Record<Target, string>>>({});
  const [isSaved, setIsSaved] = useState(false);

  /** ほかの操作を始めたときに、前の「保存しました」を消す */
  const hideSaved = () => setIsSaved(false);

  /** 切り替えを始め、前の結果を消す */
  const begin = (target: Target) => {
    setIsSaved(false);
    setFailures((current) => ({ ...current, [target]: undefined }));
  };

  /** 保存を待つ間、切り替えた先の設定を見せる。transition の中で呼ぶ */
  const show = (target: Target, next: boolean) =>
    showChange({ target, enabled: next });

  /** 保存の結果を反映する。応答が無かったときは null を渡す */
  const finish = (
    target: Target,
    next: boolean,
    result: Result<void, SaveFailure> | null,
  ) => {
    if (result?.success) {
      setSaved((current) => ({ ...current, [target]: next }));
      setIsSaved(true);
      return;
    }
    const message = isNil(result)
      ? unconfirmedMessage('通知の設定を保存できた')
      : saveFailureMessage(NOTIFICATION_SAVE_FAILED_MESSAGE, result.error);
    setFailures((current) => ({ ...current, [target]: message }));
  };

  return { enabled, saving, failures, isSaved, hideSaved, begin, show, finish };
};
