'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { omit } from 'ramda';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';
import { DISCORD_DM_SAVE_FAILED_MESSAGE } from './schema';

import {
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';
import { err } from '@/types/result';

import type { SettingsViewModel } from '../viewModel';
import type { DiscordDmKind } from './schema';

type DiscordDmSettings = Pick<
  SettingsViewModel,
  'discordDmEnabled' | 'discordDmOptOuts'
>;
/** 切り替える対象。`all` は Discord DM通知の全体 */
type SwitchTarget = 'all' | DiscordDmKind;
type EnabledTargets = Record<SwitchTarget, boolean>;
type Change = { target: SwitchTarget; enabled: boolean };
type SaveResult = Awaited<ReturnType<typeof updateDiscordDmPreference>>;

const toEnabledTargets = ({
  discordDmEnabled,
  discordDmOptOuts,
}: DiscordDmSettings): EnabledTargets => ({
  all: discordDmEnabled,
  SESSION_DAY_BEFORE: !discordDmOptOuts.includes('SESSION_DAY_BEFORE'),
  SESSION_HOUR_BEFORE: !discordDmOptOuts.includes('SESSION_HOUR_BEFORE'),
  SCHEDULE_NOT_SUBMITTED: !discordDmOptOuts.includes('SCHEDULE_NOT_SUBMITTED'),
  DATE_NOT_CONFIRMED: !discordDmOptOuts.includes('DATE_NOT_CONFIRMED'),
});

/** 全体と種類ごとの切り替えを、その場で表示に反映しながら保存し、失敗したものは最後に保存した設定へ戻す。 */
export const useDiscordDmSettings = ({
  discordDmEnabled,
  discordDmOptOuts,
}: DiscordDmSettings) => {
  const received = { discordDmEnabled, discordDmOptOuts };
  const [lastReceived, setLastReceived] = useState(received);
  const [saved, setSaved] = useState(() => toEnabledTargets(received));
  // DM 通知の確認や別のタブで設定が変わり、画面が取り直されたら、いまの設定に合わせる
  if (
    lastReceived.discordDmEnabled !== discordDmEnabled ||
    lastReceived.discordDmOptOuts !== discordDmOptOuts
  ) {
    setLastReceived(received);
    setSaved(toEnabledTargets(received));
  }
  const [{ enabled, saving }, showChange] = useOptimistic(
    { enabled: saved, saving: {} as Partial<EnabledTargets> },
    (current, change: Change) => ({
      enabled: { ...current.enabled, [change.target]: change.enabled },
      saving: { ...current.saving, [change.target]: true },
    }),
  );
  const [failures, setFailures] = useState<
    Partial<Record<SwitchTarget, string>>
  >({});
  const [isSaved, setIsSaved] = useState(false);
  const [, startTransition] = useTransition();

  const save = (target: SwitchTarget, next: boolean) => {
    setIsSaved(false);
    setFailures((current) => omit([target], current));
    startTransition(async () => {
      showChange({ target, enabled: next });
      let result: SaveResult;
      try {
        result =
          target === 'all'
            ? await updateDiscordDmPreference(next)
            : await updateDiscordDmKind({ kind: target, enabled: next });
      } catch {
        result = err({ message: UNKNOWN_SAVE_OUTCOME });
      }

      startTransition(() => {
        if (result.success) {
          setSaved((current) => ({ ...current, [target]: next }));
          setIsSaved(true);
          return;
        }
        const message =
          'reason' in result.error
            ? saveFailureMessage(DISCORD_DM_SAVE_FAILED_MESSAGE, result.error)
            : result.error.message;
        setFailures((current) => ({ ...current, [target]: message }));
      });
    });
  };

  return { enabled, saving, failures, isSaved, save };
};
