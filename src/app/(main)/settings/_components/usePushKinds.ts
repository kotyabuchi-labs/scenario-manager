import { useTransition } from 'react';

import { updatePushKind } from '../pushActions';
import { useSwitchSaves } from './useSwitchSaves';

import { confirmRepeatableSave } from '@/lib/confirmSave';

import type { SettingsViewModel } from '../viewModel';
import type { NotificationKind } from './notificationKinds';

/** プッシュ通知の種類ごとの切り替えを保存する。 */
export const usePushKinds = (optOuts: SettingsViewModel['pushOptOuts']) => {
  const isEnabled = (kind: NotificationKind) => !optOuts.includes(kind);
  const {
    enabled,
    saving,
    failures,
    isSaved,
    hideSaved: hideResult,
    begin,
    show,
    finish,
  } = useSwitchSaves<NotificationKind>({
    PARTICIPATION: isEnabled('PARTICIPATION'),
    SESSION_REQUEST: isEnabled('SESSION_REQUEST'),
    DATE_DECISION: isEnabled('DATE_DECISION'),
    SESSION_CHANGE: isEnabled('SESSION_CHANGE'),
    VIDEO: isEnabled('VIDEO'),
    SESSION_DAY_BEFORE: isEnabled('SESSION_DAY_BEFORE'),
    SESSION_HOUR_BEFORE: isEnabled('SESSION_HOUR_BEFORE'),
    SCHEDULE_NOT_SUBMITTED: isEnabled('SCHEDULE_NOT_SUBMITTED'),
    APPLICATION: isEnabled('APPLICATION'),
    DATE_NOT_CONFIRMED: isEnabled('DATE_NOT_CONFIRMED'),
    FEEDBACK: isEnabled('FEEDBACK'),
  });

  const [, startTransition] = useTransition();

  const save = (target: NotificationKind, next: boolean) => {
    begin(target);
    startTransition(async () => {
      show(target, next);
      const result = await confirmRepeatableSave(() =>
        updatePushKind({ kind: target, enabled: next }),
      );
      startTransition(() => finish(target, next, result));
    });
  };

  // そのまま返すと、台帳の抽出が呼び出し先を1つに決められない
  const hideSaved = () => hideResult();

  return { enabled, saving, failures, isSaved, hideSaved, save };
};
