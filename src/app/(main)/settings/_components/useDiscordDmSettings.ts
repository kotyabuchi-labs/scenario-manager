import { useTransition } from 'react';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';
import { useSwitchSaves } from './useSwitchSaves';

import { confirmRepeatableSave } from '@/lib/confirmSave';

import type { SettingsViewModel } from '../viewModel';
import type { DiscordDmKind } from './schema';

type DiscordDmSettings = Pick<
  SettingsViewModel,
  'discordDmEnabled' | 'discordDmOptOuts'
>;
/** 切り替える対象。`all` は Discord DM通知の全体 */
type SwitchTarget = 'all' | DiscordDmKind;

/** Discord DM通知の全体と種類ごとの切り替えを保存する。 */
export const useDiscordDmSettings = ({
  discordDmEnabled,
  discordDmOptOuts,
}: DiscordDmSettings) => {
  const { enabled, saving, failures, isSaved, begin, show, finish } =
    useSwitchSaves<SwitchTarget>({
      all: discordDmEnabled,
      SESSION_DAY_BEFORE: !discordDmOptOuts.includes('SESSION_DAY_BEFORE'),
      SESSION_HOUR_BEFORE: !discordDmOptOuts.includes('SESSION_HOUR_BEFORE'),
      SCHEDULE_NOT_SUBMITTED: !discordDmOptOuts.includes(
        'SCHEDULE_NOT_SUBMITTED',
      ),
      DATE_NOT_CONFIRMED: !discordDmOptOuts.includes('DATE_NOT_CONFIRMED'),
    });
  const [, startTransition] = useTransition();

  const save = (target: SwitchTarget, next: boolean) => {
    begin(target);
    startTransition(async () => {
      show(target, next);
      const result = await confirmRepeatableSave(() =>
        target === 'all'
          ? updateDiscordDmPreference(next)
          : updateDiscordDmKind({ kind: target, enabled: next }),
      );
      startTransition(() => finish(target, next, result));
    });
  };

  return { enabled, saving, failures, isSaved, save };
};
